# Harmony - Music Chord Analyzer

A clean, modern MIDI chord detection and analysis tool with a user-friendly interface. Built with Python Flask and Socket.IO for real-time chord analysis.

## ✨ Features

- **🎵 MIDI File Upload**: Drag & drop MIDI files for instant analysis
- **▶️ Real-time Playback**: Smooth playback controls with progress tracking
- **� RVirtual Piano**: Interactive piano with keyboard shortcuts
- **� Smarrt Chord Detection**: Automatic chord recognition with history
- **📚 Learning Tools**: 
  - Notes → Chord identification
  - Chord → Notes breakdown
- **📊 Chord Timeline**: Track all detected chords with timestamps

## 🎨 New UI Design

The interface has been completely redesigned with:
- **Clean & Modern**: Minimalist design focused on usability
- **Music-Friendly Colors**: Soft, pleasant color palette
- **Responsive Layout**: Works great on desktop and mobile
- **Accessible**: High contrast support and keyboard navigation
- **Smooth Animations**: Subtle transitions and feedback

## 🚀 Quick Start

1. **Install Dependencies**:
   ```bash
   pip install flask flask-socketio mido python-rtmidi
   ```

2. **Run the Application**:
   ```bash
   python app.py
   ```

3. **Open Your Browser**:
   Navigate to `http://localhost:5000`

## 🎹 How to Use

### Analyze Tab
1. **Upload**: Drop a MIDI file or click to browse
2. **Play**: Use the play button to start playback
3. **Piano**: Click piano keys or use keyboard shortcuts:
   - White keys: `A S D F G H J K`
   - Black keys: `W E T Y U`
4. **Watch**: See chords detected in real-time

### Learn Tab
1. **Notes to Chord**: Select notes to identify the chord
2. **Chord to Notes**: Pick a chord to see its notes

## 🛠️ Technical Stack

- **Backend**: Python Flask + Socket.IO
- **MIDI**: `mido` library for file processing
- **Chord Detection**: Custom FSM algorithm
- **Frontend**: Modern vanilla JavaScript + CSS
- **Fonts**: Inter (UI) + Fira Code (monospace)

## 📁 Project Structure

```
harmony/
├── app.py              # Flask application
├── ChordsFSM.py        # Chord detection engine
├── templates/
│   └── index.html      # Main interface
├── static/
│   ├── style.css       # Modern CSS styles
│   └── script.js       # Frontend logic
└── uploads/            # MIDI file storage
```

## 🎵 Supported Chord Types

- Major (Mj)
- Minor (Mn) 
- Dominant 7th (Dom7)
- Major 7th (Mj7)
- Minor 7th (Mn7)
- Major 6th (Mj6)
- Minor 6th (Mn6)
- Augmented (Aug)
- Diminished (Dim)
- Diminished 7th (Dim7)

## 🌟 What's New

- **Complete UI Redesign**: Fresh, modern interface
- **Better UX**: Improved navigation and interactions  
- **Cleaner Code**: Simplified CSS and JavaScript
- **Enhanced Accessibility**: Better keyboard and screen reader support
- **Mobile Friendly**: Responsive design for all devices
- **Subtle Animations**: Smooth, non-distracting transitions

## 🔧 API Endpoints

- `GET /` - Main web interface
- `POST /upload` - Upload MIDI files
- `GET /play/<filename>` - Start MIDI playback
- `GET /pause` - Pause current playback
- `GET /stop` - Stop current playback
- `POST /seek` - Seek to position in track

## 📡 WebSocket Events

- `press_key` - Simulate piano key press
- `chord_update` - Receive chord detection updates
- `note_played` - Note playback notification
- `get_chords` - Request current chord state
- `clear_history` - Clear chord history

Enjoy analyzing your music with the new Harmony interface! 🎶