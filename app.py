from flask import Flask, render_template, request, jsonify, send_from_directory
from flask_socketio import SocketIO, emit
import os
import json
import time
import threading
from werkzeug.utils import secure_filename
import pretty_midi
import ChordsFSM as chords
import fsm_parser

app = Flask(__name__)
app.config['SECRET_KEY'] = 'your-secret-key'
app.config['UPLOAD_FOLDER'] = 'uploads'
socketio = SocketIO(app, cors_allowed_origins="*")

# Ensure upload directory exists
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

# Global variables for chord detection
detected_chords = []
is_playing = False
is_paused = False
current_midi = None
playback_start_time = 0
playback_position = 0
total_duration = 0

class WebChordDetector:
    def __init__(self):
        self.original_detected_queue = chords.FSM.detected_queue
        self.lock = chords.FSM.lock
        self.all_detected_chords = []  # Store all chords ever detected
        
    def get_recent_chords(self):
        with self.lock:
            current_time = time.time()
            # Keep active chords (for current chord display)
            active_chords = [
                (chord, timestamp) for chord, timestamp in chords.FSM.detected_queue
                if current_time - timestamp < 2.0
            ]
            
            # Add new chords to permanent history
            for chord, timestamp in chords.FSM.detected_queue:
                if not any(c[0] == chord and abs(c[1] - timestamp) < 0.1 for c in self.all_detected_chords):
                    self.all_detected_chords.append((chord, timestamp))
            
            # Clean old active detections
            chords.FSM.detected_queue = active_chords
            
            return active_chords
    
    def get_all_chords(self):
        return sorted(self.all_detected_chords, key=lambda x: x[1], reverse=True)
    
    def clear_history(self):
        self.all_detected_chords = []

detector = WebChordDetector()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/upload', methods=['POST'])
def upload_file():
    if 'file' not in request.files:
        return jsonify({'error': 'No file selected'}), 400
    
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    
    if file and file.filename.lower().endswith('.mid'):
        filename = secure_filename(file.filename)
        filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        file.save(filepath)
        
        try:
            midi_data = pretty_midi.PrettyMIDI(filepath)
            return jsonify({
                'success': True,
                'filename': filename,
                'duration': midi_data.get_end_time()
            })
        except Exception as e:
            return jsonify({'error': f'Invalid MIDI file: {str(e)}'}), 400
    
    return jsonify({'error': 'Please upload a .mid file'}), 400

@app.route('/play/<filename>')
def play_midi(filename):
    global is_playing, is_paused, current_midi, playback_start_time, playback_position, total_duration
    
    if is_playing and not is_paused:
        return jsonify({'error': 'Already playing a file'}), 400
    
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], secure_filename(filename))
    if not os.path.exists(filepath):
        return jsonify({'error': 'File not found'}), 404
    
    try:
        if current_midi is None or not is_paused:
            current_midi = pretty_midi.PrettyMIDI(filepath)
            playback_position = 0
            total_duration = current_midi.get_end_time()
        
        is_playing = True
        is_paused = False
        playback_start_time = time.time() - playback_position
        
        # Start playback in a separate thread
        threading.Thread(target=play_midi_notes, args=(current_midi, playback_position), daemon=True).start()
        
        return jsonify({'success': True, 'message': 'Playback started', 'duration': total_duration})
    except Exception as e:
        return jsonify({'error': f'Error playing file: {str(e)}'}), 400

def play_midi_notes(midi_data, start_position=0):
    global is_playing, is_paused, playback_position
    
    try:
        # Collect all notes and sort by start time
        all_notes = []
        for instrument in midi_data.instruments:
            for note in instrument.notes:
                if note.start >= start_position:
                    all_notes.append((note.start, pretty_midi.note_number_to_name(note.pitch)))
        
        all_notes.sort(key=lambda x: x[0])
        
        ptime = start_position
        for note_time, key in all_notes:
            if not is_playing:  # Allow stopping playback
                break
                
            # Wait for the note time
            sleep_time = note_time - ptime
            if sleep_time > 0:
                # Sleep in small chunks to allow pausing
                slept = 0
                while slept < sleep_time and is_playing:
                    chunk = min(0.1, sleep_time - slept)
                    time.sleep(chunk)
                    slept += chunk
                    
                    # Update playback position
                    playback_position = ptime + slept
                    socketio.emit('progress_update', {
                        'position': playback_position,
                        'duration': total_duration,
                        'percentage': (playback_position / total_duration) * 100 if total_duration > 0 else 0
                    })
            
            if not is_playing:
                break
                
            chords.press(key)
            socketio.emit('note_played', {'note': key, 'time': time.time()})
            ptime = note_time
                
    except Exception as e:
        socketio.emit('error', {'message': f'Playback error: {str(e)}'})
    finally:
        if is_playing:  # Only if we finished normally
            playback_position = 0
            socketio.emit('playback_finished')
        is_playing = False

@app.route('/pause')
def pause_playback():
    global is_playing, is_paused, playback_position
    if is_playing:
        is_playing = False
        is_paused = True
        return jsonify({'success': True, 'message': 'Playback paused'})
    return jsonify({'error': 'No playback to pause'}), 400

@app.route('/stop')
def stop_playback():
    global is_playing, is_paused, playback_position, current_midi
    is_playing = False
    is_paused = False
    playback_position = 0
    current_midi = None
    return jsonify({'success': True, 'message': 'Playback stopped'})

@app.route('/restart/<filename>')
def restart_playback(filename):
    global is_playing, is_paused, playback_position, current_midi
    
    # Stop current playback
    is_playing = False
    is_paused = False
    playback_position = 0
    
    # Small delay to ensure cleanup
    time.sleep(0.1)
    
    # Start from beginning
    return play_midi(filename)

@app.route('/seek', methods=['POST'])
def seek_playback():
    global is_playing, is_paused, playback_position, current_midi
    
    data = request.get_json()
    filename = data.get('filename')
    position = data.get('position', 0)
    
    if not filename or not current_midi:
        return jsonify({'error': 'No file loaded'}), 400
    
    # Stop current playback
    was_playing = is_playing
    is_playing = False
    
    # Small delay to ensure cleanup
    time.sleep(0.1)
    
    # Set new position
    playback_position = position
    
    # Resume if was playing
    if was_playing:
        is_playing = True
        is_paused = False
        threading.Thread(target=play_midi_notes, args=(current_midi, position), daemon=True).start()
    else:
        is_paused = True
    
    return jsonify({'success': True, 'position': position})

@socketio.on('press_key')
def handle_key_press(data):
    key = data.get('key')
    if key:
        chords.press(key)
        emit('note_played', {'note': key, 'time': time.time()})

@socketio.on('get_chords')
def handle_get_chords():
    recent_chords = detector.get_recent_chords()
    all_chords = detector.get_all_chords()
    emit('chord_update', {'chords': recent_chords, 'all_chords': all_chords})

@socketio.on('clear_history')
def handle_clear_history():
    detector.clear_history()
    emit('history_cleared')

@app.route('/parse_fsm')
def parse_fsm():
    """Parse the FSM file and return analysis"""
    try:
        result = fsm_parser.parse_fsm_file('chords-stripped.fsm')
        return jsonify(result)
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# Background task to send chord updates
def background_chord_updates():
    while True:
        time.sleep(0.1)  # Check every 100ms
        recent_chords = detector.get_recent_chords()
        all_chords = detector.get_all_chords()
        socketio.emit('chord_update', {'chords': recent_chords, 'all_chords': all_chords})

# Start background task
threading.Thread(target=background_chord_updates, daemon=True).start()

if __name__ == '__main__':
    socketio.run(app, debug=True, host='0.0.0.0', port=5000)