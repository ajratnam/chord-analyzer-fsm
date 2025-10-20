// Initialize Socket.IO connection
const socket = io();

// Theme Management
class ThemeManager {
    constructor() {
        this.isDark = localStorage.getItem('harmony-dark-mode') === 'true';
        this.currentColor = localStorage.getItem('harmony-color') || 'blue';
        this.init();
    }

    init() {
        this.applyTheme();
        this.setupEventListeners();
        this.updateUI();
    }

    setupEventListeners() {
        const themeToggle = document.getElementById('themeToggle');
        const themeDropdown = document.getElementById('themeDropdown');
        const darkModeToggle = document.getElementById('darkModeToggle');
        const colorOptions = document.querySelectorAll('.color-option');

        // Toggle dropdown
        themeToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            themeDropdown.classList.toggle('show');
        });

        // Close dropdown when clicking outside
        document.addEventListener('click', (e) => {
            if (!themeDropdown.contains(e.target) && !themeToggle.contains(e.target)) {
                themeDropdown.classList.remove('show');
            }
        });

        // Dark mode toggle
        darkModeToggle.addEventListener('change', (e) => {
            this.isDark = e.target.checked;
            this.applyTheme();
            this.saveSettings();
            this.showThemeNotification(this.isDark ? 'Dark Mode' : 'Light Mode');
        });

        // Color selection
        colorOptions.forEach(option => {
            option.addEventListener('click', () => {
                this.currentColor = option.dataset.color;
                this.applyTheme();
                this.updateUI();
                this.saveSettings();
                const colorName = option.querySelector('span').textContent;
                this.showThemeNotification(`${colorName} theme`);
                themeDropdown.classList.remove('show');
            });
        });
    }

    applyTheme() {
        const themeToggle = document.getElementById('themeToggle');
        themeToggle.classList.add('changing');

        // Apply theme and color
        document.documentElement.setAttribute('data-theme', this.isDark ? 'dark' : 'light');
        document.documentElement.setAttribute('data-color', this.currentColor);

        // Add smooth transition effect
        document.body.style.transition = 'all 0.3s ease';
        setTimeout(() => {
            document.body.style.transition = '';
            themeToggle.classList.remove('changing');
        }, 600);
    }

    updateUI() {
        // Update dark mode toggle
        const darkModeToggle = document.getElementById('darkModeToggle');
        darkModeToggle.checked = this.isDark;

        // Update active color
        const colorOptions = document.querySelectorAll('.color-option');
        colorOptions.forEach(option => {
            option.classList.toggle('active', option.dataset.color === this.currentColor);
        });
    }

    saveSettings() {
        localStorage.setItem('harmony-dark-mode', this.isDark);
        localStorage.setItem('harmony-color', this.currentColor);
    }

    updateActiveTheme() {
        const themeOptions = document.querySelectorAll('.theme-option');
        themeOptions.forEach(option => {
            option.classList.toggle('active', option.dataset.theme === this.currentTheme);
        });
    }

    showThemeNotification(themeName) {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = 'theme-notification';
        notification.innerHTML = `
            <i class="fas fa-palette"></i>
            <span>Switched to ${themeName} theme</span>
        `;

        document.body.appendChild(notification);

        // Show notification
        setTimeout(() => notification.classList.add('show'), 100);

        // Hide and remove notification
        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => document.body.removeChild(notification), 300);
        }, 2000);
    }
}

// Initialize theme manager
const themeManager = new ThemeManager();

// DOM elements
const fileInput = document.getElementById('fileInput');
const uploadArea = document.getElementById('uploadArea');
const fileControls = document.getElementById('fileControls');
const fileName = document.getElementById('fileName');
const fileDuration = document.getElementById('fileDuration');
const playBtn = document.getElementById('playBtn');
const stopBtn = document.getElementById('stopBtn');
const restartBtn = document.getElementById('restartBtn');
const progressFill = document.getElementById('progressFill');
const progressSlider = document.getElementById('progressSlider');
const progressThumb = document.getElementById('progressThumb');
const currentTime = document.getElementById('currentTime');
const totalTime = document.getElementById('totalTime');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');
const chordCount = document.getElementById('chordCount');
const currentChord = document.getElementById('currentChord');
const historyList = document.getElementById('historyList');
const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');
const lastNote = document.getElementById('lastNote');

// State variables
let currentFile = null;
let isPlaying = false;
let isPaused = false;
let chordHistory = [];
let allChords = [];
let duration = 0;

// MIDI variables
let midiAccess = null;
let midiInputs = [];
let connectedDevices = new Set();

// Audio context and SoundFont synthesis
let audioContext = null;
let masterGain = null;
let activeNotes = new Map(); // Track active notes for polyphony
let pianoInstrument = null;
let soundFontLoaded = false;

// Initialize audio context
function initAudioContext() {
    if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        masterGain = audioContext.createGain();
        masterGain.gain.value = 0.8; // Master volume (100%)
        masterGain.connect(audioContext.destination);

        // Auto-resume audio context if suspended
        if (audioContext.state === 'suspended') {
            audioContext.resume();
        }

        // Load SoundFont when audio context is initialized
        loadPiano();
    }
    return audioContext.state === 'running';
}

// MIDI Functions
async function initMIDI() {
    const midiStatusText = document.getElementById('midiStatusText');
    const midiIndicator = document.getElementById('midiIndicator');
    const midiConnectBtn = document.getElementById('midiConnectBtn');

    try {
        if (!navigator.requestMIDIAccess) {
            throw new Error('Web MIDI API not supported');
        }

        midiAccess = await navigator.requestMIDIAccess();

        // Set up MIDI input listeners
        midiAccess.inputs.forEach(input => {
            setupMIDIInput(input);
        });

        // Listen for device connection changes
        midiAccess.onstatechange = handleMIDIStateChange;

        updateMIDIStatus();

    } catch (error) {
        console.warn('MIDI initialization failed:', error);
        midiStatusText.textContent = 'MIDI not available';
        midiIndicator.innerHTML = '<i class="fas fa-times"></i>';
        midiIndicator.style.color = 'var(--error)';

        if (error.name === 'SecurityError') {
            midiConnectBtn.style.display = 'inline-flex';
            midiConnectBtn.onclick = () => initMIDI();
        }
    }
}

function setupMIDIInput(input) {
    console.log(`Setting up MIDI input: ${input.name}`);

    input.onmidimessage = (event) => {
        const [command, note, velocity] = event.data;

        // Note On (144-159) and Note Off (128-143)
        const isNoteOn = (command >= 144 && command <= 159) && velocity > 0;
        const isNoteOff = (command >= 128 && command <= 143) ||
            ((command >= 144 && command <= 159) && velocity === 0);

        if (isNoteOn || isNoteOff) {
            const noteName = midiNoteToName(note);

            if (isNoteOn) {
                handleMIDINoteOn(noteName, velocity);
            } else {
                handleMIDINoteOff(noteName);
            }
        }
    };
}

function midiNoteToName(midiNote) {
    const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const octave = Math.floor(midiNote / 12) - 1;
    const noteName = noteNames[midiNote % 12];
    return `${noteName}${octave}`;
}

function handleMIDINoteOn(noteName, velocity) {
    console.log(`MIDI Note On: ${noteName} (velocity: ${velocity})`);

    // Track pressed keys
    currentlyPressedKeys.add(noteName);

    // Cancel any ongoing chord animation when new keys are pressed
    cancelCurrentChordAnimation();

    // Find corresponding piano key and activate it
    let keyElement = document.querySelector(`[data-note="${noteName}"]`);

    // If exact octave not found, try to map to visible piano range (4-5)
    if (!keyElement) {
        const noteWithoutOctave = noteName.replace(/\d+$/, '');
        keyElement = document.querySelector(`[data-note="${noteWithoutOctave}4"]`) ||
            document.querySelector(`[data-note="${noteWithoutOctave}5"]`);
    }

    if (keyElement) {
        keyElement.classList.add('active');
    }

    // Play the note audio
    playNote(noteName, 1.0);

    // Send to chord detection
    socket.emit('press_key', { key: noteName });

    // Update last played note display
    lastNote.textContent = noteName;
}

function handleMIDINoteOff(noteName) {
    console.log(`MIDI Note Off: ${noteName}`);

    // Remove from pressed keys
    currentlyPressedKeys.delete(noteName);

    // If no keys are pressed, reset chord detection state
    if (currentlyPressedKeys.size === 0) {
        lastChordDetected = null;
        if (chordDetectionTimeout) {
            clearTimeout(chordDetectionTimeout);
            chordDetectionTimeout = null;
        }
    }

    // Find corresponding piano key and deactivate it
    let keyElement = document.querySelector(`[data-note="${noteName}"]`);

    // If exact octave not found, try to map to visible piano range (4-5)
    if (!keyElement) {
        const noteWithoutOctave = noteName.replace(/\d+$/, '');
        keyElement = document.querySelector(`[data-note="${noteWithoutOctave}4"]`) ||
            document.querySelector(`[data-note="${noteWithoutOctave}5"]`);
    }

    if (keyElement) {
        keyElement.classList.remove('active');
    }

    // Stop the note audio
    stopNote(noteName);
}

function handleMIDIStateChange(event) {
    console.log(`MIDI device ${event.port.state}: ${event.port.name}`);

    if (event.port.type === 'input') {
        if (event.port.state === 'connected') {
            setupMIDIInput(event.port);
            connectedDevices.add(event.port.name);
        } else if (event.port.state === 'disconnected') {
            connectedDevices.delete(event.port.name);
        }

        updateMIDIStatus();
    }
}

function updateMIDIStatus() {
    const midiStatusText = document.getElementById('midiStatusText');
    const midiIndicator = document.getElementById('midiIndicator');

    if (!midiAccess) return;

    const inputs = Array.from(midiAccess.inputs.values());
    const connectedInputs = inputs.filter(input => input.state === 'connected');

    if (connectedInputs.length > 0) {
        midiStatusText.textContent = `MIDI: ${connectedInputs[0].name}`;
        if (connectedInputs.length > 1) {
            midiStatusText.textContent += ` (+${connectedInputs.length - 1} more)`;
        }
        midiIndicator.innerHTML = '<i class="fas fa-circle"></i>';
        midiIndicator.style.color = 'var(--success)';
    } else {
        midiStatusText.textContent = 'No MIDI devices connected';
        midiIndicator.innerHTML = '<i class="fas fa-circle"></i>';
        midiIndicator.style.color = 'var(--text-secondary)';
    }
}

// Load the piano soundfont using Soundfont.js
async function loadPiano() {
    const statusElement = document.getElementById('soundFontStatus');

    try {
        // Hide the status element
        if (statusElement) {
            statusElement.style.display = 'none';
        }

        // Check if Soundfont library is available
        if (typeof Soundfont === 'undefined') {
            throw new Error('Soundfont library not loaded');
        }

        if (!pianoInstrument) {
            pianoInstrument = await Soundfont.instrument(audioContext, 'acoustic_grand_piano', {
                soundfont: 'SalamanderGrandPiano',
                destination: masterGain
            });
            soundFontLoaded = true;
            console.log("✅ Piano SoundFont loaded!");
        }

    } catch (error) {
        console.warn('Failed to load SoundFont, falling back to oscillators:', error);
        soundFontLoaded = false;
    }
}



// Note frequency mapping
const noteFrequencies = (() => {
    const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const frequencies = {};

    for (let octave = 0; octave <= 8; octave++) {
        for (let i = 0; i < notes.length; i++) {
            // semitone distance from A4
            const semitoneFromA4 = i - 9 + 12 * (octave - 4);
            const freq = 440 * Math.pow(2, semitoneFromA4 / 12);
            frequencies[`${notes[i]}${octave}`] = parseFloat(freq.toFixed(2));
        }
    }

    // Optional: also add note names without octave (defaults to 4)
    for (let i = 0; i < notes.length; i++) {
        frequencies[notes[i]] = frequencies[`${notes[i]}4`];
    }

    return frequencies;
})();


// Play a note with SoundFont or fallback to Web Audio API
function playNote(noteName, duration = 1.2) {
    if (!initAudioContext()) {
        console.warn('Audio context not available');
        return;
    }

    if (soundFontLoaded && pianoInstrument) {
        playSoundFontNote(noteName, duration);
    } else {
        playOscillatorNote(noteName, duration);
    }
}

// Play note using SoundFont
async function playSoundFontNote(noteName, duration = 1.2) {
    try {
        if (!pianoInstrument) await loadPiano();

        console.log(`🎶 Playing: ${noteName}`);
        const now = audioContext.currentTime;
        const player = pianoInstrument.play(noteName, now, { duration });

        // Track active note for stopping if needed
        activeNotes.set(noteName, { player, stopTime: now + duration });
        setTimeout(() => activeNotes.delete(noteName), duration * 1000 + 200);

        return player;

    } catch (error) {
        console.warn('SoundFont playback failed, falling back to oscillator:', error);
        playOscillatorNote(noteName, duration);
    }
}



// Fallback oscillator-based note playing
function playOscillatorNote(noteName, duration = 1.2) {
    const frequency = noteFrequencies[noteName];
    if (!frequency) {
        console.warn('No frequency found for note:', noteName);
        return;
    }

    const now = audioContext.currentTime;
    const gainNode = audioContext.createGain();
    gainNode.gain.setValueAtTime(0, now);
    gainNode.connect(masterGain);

    // 🎹 Create multiple detuned oscillators for richer, more natural tone
    const oscillators = [];
    const detuneCents = [-3, 0, +2]; // small detune for realism
    const gains = [0.3, 0.4, 0.2];

    detuneCents.forEach((detune, idx) => {
        const osc = audioContext.createOscillator();
        osc.type = idx === 1 ? 'triangle' : 'sine'; // mix types for complex tone
        osc.frequency.setValueAtTime(frequency, now);
        osc.detune.setValueAtTime(detune, now);

        const oscGain = audioContext.createGain();
        oscGain.gain.value = gains[idx];

        osc.connect(oscGain).connect(gainNode);
        osc.start(now);
        osc.stop(now + duration);
        oscillators.push({ osc, oscGain });
    });

    // ✨ Add subtle overtone (4th harmonic) for brightness
    const overtone = audioContext.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(frequency * 4, now);
    const overtoneGain = audioContext.createGain();
    overtoneGain.gain.value = 0.05;
    overtone.connect(overtoneGain).connect(gainNode);
    overtone.start(now);
    overtone.stop(now + duration);

    // 🪶 ADSR Envelope (piano-like)
    // Very fast attack, quick decay, long tail
    gainNode.gain.linearRampToValueAtTime(1.0, now + 0.01);        // Attack
    gainNode.gain.exponentialRampToValueAtTime(0.4, now + 0.15);   // Decay
    gainNode.gain.exponentialRampToValueAtTime(0.2, now + 0.5);    // Sustain
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + duration); // Release

    // 🧹 Cleanup
    activeNotes.set(noteName, { oscillators, overtone, gainNode, stopTime: now + duration });
    setTimeout(() => activeNotes.delete(noteName), duration * 1000 + 200);
}

function stopNote(noteName) {
    const noteData = activeNotes.get(noteName);
    if (!noteData) return;

    // Stop SoundFont player
    if (noteData.player && noteData.player.stop) {
        try {
            noteData.player.stop();
        } catch (e) {
            // Player might already be stopped
        }
    }

    // Stop oscillators (fallback)
    if (noteData.oscillators) {
        const now = audioContext.currentTime;
        if (noteData.gainNode) {
            noteData.gainNode.gain.cancelScheduledValues(now);
            noteData.gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
        }

        noteData.oscillators.forEach(({ osc }) => {
            try {
                osc.stop(now + 0.05);
            } catch (e) {
                // Oscillator might already be stopped
            }
        });

        if (noteData.overtone) {
            try {
                noteData.overtone.stop(now + 0.05);
            } catch (e) {
                // Overtone might already be stopped
            }
        }
    }

    activeNotes.delete(noteName);
}


// File upload handling
uploadArea.addEventListener('click', () => fileInput.click());
uploadArea.addEventListener('dragover', handleDragOver);
uploadArea.addEventListener('dragleave', handleDragLeave);
uploadArea.addEventListener('drop', handleDrop);
fileInput.addEventListener('change', handleFileSelect);

function handleDragOver(e) {
    e.preventDefault();
    uploadArea.classList.add('dragover');
}

function handleDragLeave(e) {
    e.preventDefault();
    uploadArea.classList.remove('dragover');
}

function handleDrop(e) {
    e.preventDefault();
    uploadArea.classList.remove('dragover');
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        handleFile(files[0]);
    }
}

function handleFileSelect(e) {
    if (e.target.files.length > 0) {
        handleFile(e.target.files[0]);
    }
}

function resetPlayerState() {
    // Stop any current playback
    if (isPlaying || isPaused) {
        fetch('/stop')
            .then(response => response.json())
            .catch(error => console.log('Stop request failed:', error));
    }

    // Reset state variables
    isPlaying = false;
    isPaused = false;
    isDragging = false;

    // Reset UI elements
    updateSliderPosition(0);
    currentTime.textContent = '0:00';

    // Reset chord display
    currentChord.querySelector('.chord-name').textContent = 'No chord detected';
    currentChord.querySelector('.chord-time').textContent = '';

    // Update button visibility to initial state
    updateButtonVisibility();
}

function handleFile(file) {
    if (!file.name.toLowerCase().endsWith('.mid') && !file.name.toLowerCase().endsWith('.midi')) {
        showStatus('Please select a MIDI file (.mid or .midi)', 'error');
        return;
    }

    // Reset player state before uploading new file
    resetPlayerState();

    const formData = new FormData();
    formData.append('file', file);

    showStatus('Uploading file...', 'loading');

    fetch('/upload', {
        method: 'POST',
        body: formData
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                currentFile = data.filename;
                duration = data.duration;
                fileName.textContent = `File: ${data.filename}`;
                fileDuration.textContent = `Duration: ${formatTime(data.duration)}`;
                totalTime.textContent = formatTime(data.duration);
                fileControls.style.display = 'block';
                updateButtonVisibility(); // Initialize button visibility
                showStatus('File uploaded successfully', 'success');
            } else {
                showStatus(data.error, 'error');
            }
        })
        .catch(error => {
            showStatus('Upload failed: ' + error.message, 'error');
        });
}

// Playback controls - Play/Pause toggle
playBtn.addEventListener('click', () => {
    if (!currentFile) return;

    if (isPlaying) {
        // Pause
        fetch('/pause')
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    pausePlayback();
                    showStatus('Playback paused', 'success');
                }
            })
            .catch(error => {
                showStatus('Pause failed: ' + error.message, 'error');
            });
    } else {
        // Play/Resume
        fetch(`/play/${currentFile}`)
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    startPlayback();
                    showStatus('Playing...', 'playing');
                } else {
                    showStatus(data.error, 'error');
                }
            })
            .catch(error => {
                showStatus('Playback failed: ' + error.message, 'error');
            });
    }
});

// Stop button acts as Resume
stopBtn.addEventListener('click', () => {
    if (!currentFile) return;

    if (isPaused) {
        // Resume
        fetch(`/play/${currentFile}`)
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    startPlayback();
                    showStatus('Playback resumed', 'playing');
                } else {
                    showStatus(data.error, 'error');
                }
            })
            .catch(error => {
                showStatus('Resume failed: ' + error.message, 'error');
            });
    }
});

// Remove the separate stop button handler since it's now integrated with play button

restartBtn.addEventListener('click', () => {
    if (!currentFile) return;

    fetch(`/restart/${currentFile}`)
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                restartPlayback();
                showStatus('Playback restarted', 'playing');
            } else {
                showStatus(data.error, 'error');
            }
        })
        .catch(error => {
            showStatus('Restart failed: ' + error.message, 'error');
        });
});

clearHistoryBtn.addEventListener('click', () => {
    socket.emit('clear_history');
});

// Draggable progress slider
let isDragging = false;

function updateSliderPosition(percentage) {
    progressFill.style.width = `${percentage}%`;
    progressThumb.style.left = `${percentage}%`;
}

function seekToPosition(percentage) {
    if (!currentFile || !duration) return;

    const seekTime = (percentage / 100) * duration;

    // Update time display immediately, even during pause
    currentTime.textContent = formatTime(seekTime);

    // Send seek request to server
    fetch('/seek', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            filename: currentFile,
            position: seekTime
        })
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                showStatus(`Seeked to ${formatTime(seekTime)}`, 'success');
            } else {
                showStatus(data.error, 'error');
            }
        })
        .catch(error => {
            showStatus('Seek failed: ' + error.message, 'error');
        });
}

// Mouse events for slider
progressSlider.addEventListener('mousedown', (e) => {
    if (!currentFile || !duration) return;

    isDragging = true;
    const rect = progressSlider.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const percentage = Math.max(0, Math.min(100, (clickX / rect.width) * 100));

    updateSliderPosition(percentage);
    seekToPosition(percentage);
});

document.addEventListener('mousemove', (e) => {
    if (!isDragging || !currentFile || !duration) return;

    const rect = progressSlider.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const percentage = Math.max(0, Math.min(100, (clickX / rect.width) * 100));

    updateSliderPosition(percentage);
    seekToPosition(percentage);
});

document.addEventListener('mouseup', () => {
    isDragging = false;
});

// Touch events for mobile
progressSlider.addEventListener('touchstart', (e) => {
    if (!currentFile || !duration) return;

    e.preventDefault();
    isDragging = true;
    const rect = progressSlider.getBoundingClientRect();
    const touch = e.touches[0];
    const clickX = touch.clientX - rect.left;
    const percentage = Math.max(0, Math.min(100, (clickX / rect.width) * 100));

    updateSliderPosition(percentage);
    seekToPosition(percentage);
});

document.addEventListener('touchmove', (e) => {
    if (!isDragging || !currentFile || !duration) return;

    e.preventDefault();
    const rect = progressSlider.getBoundingClientRect();
    const touch = e.touches[0];
    const clickX = touch.clientX - rect.left;
    const percentage = Math.max(0, Math.min(100, (clickX / rect.width) * 100));

    updateSliderPosition(percentage);
    seekToPosition(percentage);
});

document.addEventListener('touchend', () => {
    isDragging = false;
});

function startPlayback() {
    isPlaying = true;
    isPaused = false;
    updateButtonVisibility();
}

function pausePlayback() {
    isPlaying = false;
    isPaused = true;
    updateButtonVisibility();
}

function stopPlayback() {
    isPlaying = false;
    isPaused = false;
    updateButtonVisibility();
    updateSliderPosition(0);
    currentTime.textContent = '0:00';
}

function restartPlayback() {
    resetPlayerState();
}

function updateButtonVisibility() {
    const playIcon = playBtn.querySelector('i');
    const stopIcon = stopBtn.querySelector('i');

    if (isPlaying) {
        // Playing State: Show Pause + Restart
        playIcon.className = 'fas fa-pause';
        playBtn.style.display = 'flex';
        stopBtn.style.display = 'none';
        restartBtn.style.display = 'flex';
    } else if (isPaused) {
        // Paused State: Show Resume + Restart
        playBtn.style.display = 'none';
        stopIcon.className = 'fas fa-play';
        stopBtn.style.display = 'flex';
        restartBtn.style.display = 'flex';
    } else {
        // Initial/Stopped State: Show only Play
        playIcon.className = 'fas fa-play';
        playBtn.style.display = 'flex';
        stopBtn.style.display = 'none';
        restartBtn.style.display = 'none';
    }
}

// Virtual piano handling
const pianoKeys = document.querySelectorAll('.key');
pianoKeys.forEach(key => {
    key.addEventListener('mousedown', () => pressKey(key));
    key.addEventListener('mouseup', () => releaseKey(key));
    key.addEventListener('mouseleave', () => releaseKey(key));
});

function pressKey(keyElement) {
    const note = keyElement.dataset.note;
    keyElement.classList.add('active');

    // Play audio
    playNote(note, 1.0);

    socket.emit('press_key', { key: note });
}

function releaseKey(keyElement) {
    const note = keyElement.dataset.note;
    keyElement.classList.remove('active');

    // Stop the note audio
    stopNote(note);
}

// Keyboard support for piano
document.addEventListener('keydown', (e) => {
    const keyMap = {
        'a': 'C4', 'w': 'C#4', 's': 'D4', 'e': 'D#4', 'd': 'E4',
        'f': 'F4', 't': 'F#4', 'g': 'G4', 'y': 'G#4', 'h': 'A4',
        'u': 'A#4', 'j': 'B4'
    };

    const note = keyMap[e.key.toLowerCase()];
    if (note && !e.repeat) {
        const keyElement = document.querySelector(`[data-note="${note}"]`);
        if (keyElement) {
            pressKey(keyElement);
        }
    }
});

document.addEventListener('keyup', (e) => {
    const keyMap = {
        'a': 'C4', 'w': 'C#4', 's': 'D4', 'e': 'D#4', 'd': 'E4',
        'f': 'F4', 't': 'F#4', 'g': 'G4', 'y': 'G#4', 'h': 'A4',
        'u': 'A#4', 'j': 'B4'
    };

    const note = keyMap[e.key.toLowerCase()];
    if (note) {
        const keyElement = document.querySelector(`[data-note="${note}"]`);
        if (keyElement) {
            releaseKey(keyElement);
        }
    }
});

// Remove duplicate socket handlers since they're now in showStatus function

socket.on('note_played', (data) => {
    lastNote.textContent = data.note;

    // Play audio for MIDI playback
    playNote(data.note, 0.5);

    // Visual feedback for played note - normalize to piano octave range
    const noteWithoutOctave = data.note.replace(/\d+$/, ''); // Remove octave number
    const normalizedNote = noteWithoutOctave + '4'; // Map to octave 4

    // Try to find the key with the normalized note, or fall back to octave 5 for higher notes
    let keyElement = document.querySelector(`[data-note="${normalizedNote}"]`);
    if (!keyElement && noteWithoutOctave !== 'C') {
        // For notes that don't exist in octave 4 (like high C), try octave 5
        keyElement = document.querySelector(`[data-note="${noteWithoutOctave}5"]`);
    }

    if (keyElement) {
        keyElement.classList.add('active');

        setTimeout(() => {
            keyElement.classList.remove('active');
        }, 300);
    }
});

socket.on('chord_update', (data) => {
    updateChordDisplay(data.chords);
    if (data.all_chords) {
        updateChordHistory(data.all_chords);
    }
});



socket.on('progress_update', (data) => {
    updateProgress(data.position, data.duration, data.percentage);
});

socket.on('history_cleared', () => {
    allChords = [];
    updateChordHistory([]);
    showStatus('Chord history cleared', 'success');
});

socket.on('playback_finished', () => {
    stopPlayback();
    showStatus('Playback finished', 'success');
});

socket.on('error', (data) => {
    showStatus(data.message, 'error');
});



// Chord display functions
function updateChordDisplay(chords) {
    const chordNameEl = currentChord.querySelector('.chord-name');
    const chordTimeEl = currentChord.querySelector('.chord-time');

    if (chords.length === 0) {
        chordNameEl.textContent = 'No Chord';
        chordTimeEl.textContent = '';
        return;
    }

    // Get the most recent chord
    const latestChord = chords[chords.length - 1];
    const [chordName, timestamp] = latestChord;

    // Check if this is a new chord (different from current display)
    const isNewChord = chordNameEl.textContent !== chordName;

    // Update current chord display
    chordNameEl.textContent = chordName;
    chordTimeEl.textContent = new Date(timestamp * 1000).toLocaleTimeString();

    // Note: Automatic chord playback disabled for main analyze tab
}

// Parse chord name to note array (e.g., "CMj" -> ["C", "E", "G"])
function parseChordToNotes(chordName) {
    const chordMatch = chordName.match(/^([A-G]#?)(.+)$/);
    if (chordMatch) {
        const [, root, type] = chordMatch;
        return getChordKeys(root, type);
    }
    return null;
}





function updateChordHistory(chords) {
    // Check if chord list has changed
    const chordsChanged = JSON.stringify(allChords) !== JSON.stringify(chords);

    if (chordsChanged) {
        // Only rebuild the list when chords actually change
        allChords = chords;

        // Update chord count
        chordCount.textContent = `${chords.length} chord${chords.length !== 1 ? 's' : ''}`;

        // Clear existing history
        historyList.innerHTML = '';

        if (chords.length === 0) {
            historyList.innerHTML = `
                <div class="empty-message">
                    <i class="fas fa-music"></i>
                    <p>Play some notes to see chord detection</p>
                </div>
            `;
            return;
        }

        // Display all chords (newest first - already sorted by backend)
        chords.forEach(([chordName, timestamp], index) => {
            const chordItem = document.createElement('div');
            chordItem.className = 'chord-item';
            chordItem.dataset.timestamp = timestamp; // Store timestamp for updates

            const timeStr = new Date(timestamp * 1000).toLocaleTimeString();
            const timeAgo = getTimeAgo(timestamp);

            chordItem.innerHTML = `
                <span class="chord-item-name">${chordName}</span>
                <span class="chord-item-time" title="${timeStr}">${timeAgo}</span>
            `;

            // Add entrance animation for new items
            if (index < 3) {
                chordItem.style.opacity = '0';
                chordItem.style.transform = 'translateX(-20px)';
                historyList.appendChild(chordItem);

                setTimeout(() => {
                    chordItem.style.transition = 'all 0.3s ease';
                    chordItem.style.opacity = '1';
                    chordItem.style.transform = 'translateX(0)';
                }, index * 50);
            } else {
                historyList.appendChild(chordItem);
            }
        });
    } else {
        // Just update the time display without rebuilding
        updateChordTimeDisplays();
    }
}

// Function to update only the time displays
function updateChordTimeDisplays() {
    const chordItems = historyList.querySelectorAll('.chord-item');
    chordItems.forEach(chordItem => {
        const timestamp = parseFloat(chordItem.dataset.timestamp);
        if (timestamp) {
            const timeElement = chordItem.querySelector('.chord-item-time');
            if (timeElement) {
                const timeStr = new Date(timestamp * 1000).toLocaleTimeString();
                const timeAgo = getTimeAgo(timestamp);
                timeElement.textContent = timeAgo;
                timeElement.title = timeStr;
            }
        }
    });
}

function updateProgress(position, totalDuration, percentage) {
    if (!isDragging) { // Only update if not dragging
        updateSliderPosition(percentage);
    }
    currentTime.textContent = formatTime(position);
    if (totalDuration > 0) {
        totalTime.textContent = formatTime(totalDuration);
    }
}

function getTimeAgo(timestamp) {
    const now = Date.now() / 1000;
    const diff = now - timestamp;

    if (diff < 1) return 'Just now';
    if (diff < 60) return `${Math.floor(diff)}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
}

function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

// Status display function
function showStatus(message, type = 'info') {
    statusText.textContent = message;
    statusDot.className = 'status-dot';

    if (type === 'error') {
        statusDot.style.background = 'var(--error)';
    } else if (type === 'playing') {
        statusDot.style.background = 'var(--primary)';
    } else if (type === 'success') {
        statusDot.style.background = 'var(--success)';
    } else {
        statusDot.style.background = 'var(--success)';
    }

    // Auto-clear status after 5 seconds for non-persistent states
    if (type !== 'playing') {
        setTimeout(() => {
            if (statusText.textContent === message) {
                statusText.textContent = 'Ready';
                statusDot.style.background = 'var(--success)';
            }
        }, 5000);
    }
}



// Connection status updates
socket.on('connect', () => {
    const connectionStatus = document.getElementById('connectionStatus');
    const indicator = connectionStatus.querySelector('.status-dot');
    const text = connectionStatus.querySelector('span');

    indicator.style.background = 'var(--success)';
    text.textContent = 'Connected';
    showStatus('Connected to server', 'success');
});

socket.on('disconnect', () => {
    const connectionStatus = document.getElementById('connectionStatus');
    const indicator = connectionStatus.querySelector('.status-dot');
    const text = connectionStatus.querySelector('span');

    indicator.style.background = 'var(--error)';
    text.textContent = 'Disconnected';
    showStatus('Disconnected from server', 'error');
});

// Request chord updates periodically (less frequent to reduce flickering)
setInterval(() => {
    socket.emit('get_chords');
}, 2000);

// Initialize MIDI when page loads
document.addEventListener('DOMContentLoaded', () => {
    // Initialize MIDI after a short delay to ensure DOM is ready
    setTimeout(initMIDI, 500);
});

// Tab System
const navTabs = document.querySelectorAll('.nav-tab');
const tabContents = document.querySelectorAll('.tab-content');

navTabs.forEach(tab => {
    tab.addEventListener('click', () => {
        const targetTab = tab.dataset.tab;

        // Remove active class from all nav tabs and contents
        navTabs.forEach(nav => nav.classList.remove('active'));
        tabContents.forEach(content => content.classList.remove('active'));

        // Add active class to clicked nav tab and corresponding content
        tab.classList.add('active');
        document.getElementById(`${targetTab}-tab`).classList.add('active');
    });
});

// Learn Tab Functionality
const noteCheckboxes = document.querySelectorAll('input[data-key]');
const keysToChordResult = document.getElementById('keysToChordResult');
const clearKeysBtn = document.getElementById('clearKeysBtn');
const rootNoteSelect = document.getElementById('rootNote');
const chordTypeSelect = document.getElementById('chordType');
const chordToKeysResult = document.getElementById('chordToKeysResult');
const clearChordBtn = document.getElementById('clearChordBtn');

// Note names array for chord calculations
const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Chord definitions
const chordDefinitions = {
    'Mj': [0, 4, 7],           // Major: Root, Major 3rd, Perfect 5th
    'Mn': [0, 3, 7],           // Minor: Root, Minor 3rd, Perfect 5th
    'Dom7': [0, 4, 7, 10],     // Dominant 7th: Root, Major 3rd, Perfect 5th, Minor 7th
    'Mj7': [0, 4, 7, 11],      // Major 7th: Root, Major 3rd, Perfect 5th, Major 7th
    'Mn7': [0, 3, 7, 10],      // Minor 7th: Root, Minor 3rd, Perfect 5th, Minor 7th
    'Mj6': [0, 4, 7, 9],       // Major 6th: Root, Major 3rd, Perfect 5th, Major 6th
    'Mn6': [0, 3, 7, 9],       // Minor 6th: Root, Minor 3rd, Perfect 5th, Major 6th
    'Aug': [0, 4, 8],          // Augmented: Root, Major 3rd, Augmented 5th
    'Dim': [0, 3, 6],          // Diminished: Root, Minor 3rd, Diminished 5th
    'Dim7': [0, 3, 6, 9],       // Diminished 7th: Root, Minor 3rd, Diminished 5th, Diminished 7th
    'Aug': [0, 4, 8],          // Augmented: Root, Major 3rd, Augmented 5th
    'Dim': [0, 3, 6],          // Diminished: Root, Minor 3rd, Diminished 5th
    'Dim7': [0, 3, 6, 9]       // Diminished 7th: Root, Minor 3rd, Diminished 5th, Diminished 7th
};

// State to prevent infinite loops during sync
let isSyncing = false;

// Keys to Chord functionality
noteCheckboxes.forEach(checkbox => {
    checkbox.addEventListener('change', () => {
        initAudioContext(); // Ensure audio context is ready
        updateKeysToChord();
    });
});

clearKeysBtn.addEventListener('click', () => {
    // Cancel any ongoing animation
    cancelLearnTabAnimation();

    isSyncing = true;

    // Clear note checkboxes
    noteCheckboxes.forEach(checkbox => {
        checkbox.checked = false;
    });

    // Clear chord selector
    rootNoteSelect.value = '';
    chordTypeSelect.value = '';

    // Clear displays
    keysToChordResult.textContent = 'Select notes';
    chordToKeysResult.textContent = 'Select chord';

    // Clear piano
    clearPianoHighlights();

    isSyncing = false;
});

function updateKeysToChord() {
    // Cancel any ongoing animation when selection changes
    cancelLearnTabAnimation();

    const selectedKeys = Array.from(noteCheckboxes)
        .filter(cb => cb.checked)
        .map(cb => cb.value)
        .sort((a, b) => noteNames.indexOf(a) - noteNames.indexOf(b));

    if (selectedKeys.length === 0) {
        keysToChordResult.textContent = 'Select notes';
        clearPianoHighlights();
        // Clear chord selector when no notes selected
        if (!isSyncing) {
            isSyncing = true;
            rootNoteSelect.value = '';
            chordTypeSelect.value = '';
            chordToKeysResult.textContent = 'Select chord';
            isSyncing = false;
        }
        return;
    }

    if (selectedKeys.length < 3) {
        keysToChordResult.textContent = 'Select at least 3 notes';
        highlightPianoKeys(selectedKeys);
        // Play the selected notes even if less than 3 (no animation)
        if (selectedKeys.length > 0 && !isSyncing) {
            setTimeout(() => playChord(selectedKeys, 1.5), 100);
        }
        return;
    }

    const identifiedChord = identifyChord(selectedKeys);
    keysToChordResult.textContent = identifiedChord || 'Unknown chord';
    highlightPianoKeys(selectedKeys);

    // Play the chord when identified or notes selected
    if (!isSyncing) {
        setTimeout(() => playChord(selectedKeys, 1.5), 100);
    }

    // Sync with chord selector if chord was identified
    if (identifiedChord && !isSyncing) {
        syncToChordSelector(identifiedChord);
    } else if (!identifiedChord && !isSyncing) {
        // Clear chord selector when chord is unidentified
        isSyncing = true;
        rootNoteSelect.value = '';
        chordTypeSelect.value = '';
        chordToKeysResult.textContent = 'Select chord';
        isSyncing = false;
    }
}

function identifyChord(keys) {
    // Try each key as root note
    for (let rootIndex = 0; rootIndex < keys.length; rootIndex++) {
        const root = keys[rootIndex];
        const rootNoteIndex = noteNames.indexOf(root);

        // Calculate intervals from this root
        const intervals = keys.map(key => {
            const keyIndex = noteNames.indexOf(key);
            return (keyIndex - rootNoteIndex + 12) % 12;
        }).sort((a, b) => a - b);

        // Check against known chord patterns
        for (const [chordType, pattern] of Object.entries(chordDefinitions)) {
            if (arraysEqual(intervals, pattern)) {
                return `${root}${chordType}`;
            }
        }
    }

    return null;
}

function arraysEqual(a, b) {
    return a.length === b.length && a.every((val, i) => val === b[i]);
}

// Chord to Keys functionality
rootNoteSelect.addEventListener('change', () => {
    initAudioContext(); // Ensure audio context is ready
    updateChordToKeys();
});
chordTypeSelect.addEventListener('change', () => {
    initAudioContext(); // Ensure audio context is ready
    updateChordToKeys();
});

clearChordBtn.addEventListener('click', () => {
    // Cancel any ongoing animation
    cancelLearnTabAnimation();

    isSyncing = true;

    // Clear chord selector
    rootNoteSelect.value = '';
    chordTypeSelect.value = '';

    // Clear note checkboxes
    noteCheckboxes.forEach(checkbox => {
        checkbox.checked = false;
    });

    // Clear displays
    chordToKeysResult.textContent = 'Select chord';
    keysToChordResult.textContent = 'Select notes';

    // Clear piano
    clearPianoHighlights();

    isSyncing = false;
});

function updateChordToKeys() {
    // Cancel any ongoing animation when selection changes
    cancelLearnTabAnimation();

    const rootNote = rootNoteSelect.value;
    const chordType = chordTypeSelect.value;

    if (!rootNote || !chordType) {
        chordToKeysResult.textContent = 'Select chord';
        clearPianoHighlights();
        // Clear note checkboxes when no chord selected
        if (!isSyncing) {
            isSyncing = true;
            noteCheckboxes.forEach(checkbox => {
                checkbox.checked = false;
            });
            keysToChordResult.textContent = 'Select notes';
            isSyncing = false;
        }
        return;
    }

    const chordKeys = getChordKeys(rootNote, chordType);
    if (chordKeys) {
        chordToKeysResult.innerHTML = chordKeys.map(key =>
            `<span class="key-badge">${key}</span>`
        ).join('');
        highlightPianoKeys(chordKeys);

        // Play the chord when selected (force animation since it's a proper chord)
        if (!isSyncing) {
            setTimeout(() => playChord(chordKeys, 1.5, true), 100);
        }

        // Sync with note checkboxes
        if (!isSyncing) {
            syncToNoteCheckboxes(chordKeys, `${rootNote}${chordType}`);
        }
    } else {
        chordToKeysResult.textContent = 'Invalid chord';
        clearPianoHighlights();
    }
}

function getChordKeys(root, chordType) {
    const pattern = chordDefinitions[chordType];
    if (!pattern) return null;

    const rootIndex = noteNames.indexOf(root);
    if (rootIndex === -1) return null;

    // Normalize notes to be without octaves first for easier comparison
    return pattern.map(interval => {
        const noteIndex = (rootIndex + interval) % 12;
        return noteNames[noteIndex];
    });
}

// Piano highlighting functions
function highlightPianoKeys(keys) {
    // Clear previous highlights
    clearPianoHighlights();

    // Map chord notes to proper octaves for consistent highlighting and playing
    const keysWithOctaves = mapChordNotesToOctaves(keys);

    // Highlight the chord keys
    keysWithOctaves.forEach((key, index) => {
        let keyElement = document.querySelector(`.learn-piano [data-note="${key}"]`);

        if (keyElement) {
            keyElement.classList.add('highlighted');
            if (index === 0) {
                keyElement.classList.add('root-note');
            }
        }
    });

    // Update highlighted notes display
    const highlightedNotes = document.getElementById('highlightedNotes');
    highlightedNotes.textContent = keys.join(', ');
}

// Helper function to map chord notes to proper octaves
function mapChordNotesToOctaves(keys) {
    const keysWithOctaves = [];
    let currentOctave = 4;

    for (let i = 0; i < keys.length; i++) {
        const currentNote = keys[i];
        const currentNoteIndex = noteNames.indexOf(currentNote);

        if (i > 0) {
            const previousNote = keys[i - 1];
            const previousNoteIndex = noteNames.indexOf(previousNote);

            // If current note index is less than previous, we've wrapped around to next octave
            if (currentNoteIndex <= previousNoteIndex) {
                currentOctave++;
            }
        }

        // Check if this octave exists on the piano, fallback if needed
        const targetNote = `${currentNote}${currentOctave}`;
        const keyElement = document.querySelector(`.learn-piano [data-note="${targetNote}"]`);

        if (keyElement) {
            keysWithOctaves.push(targetNote);
        } else {
            // Fallback to available octave
            const fallbackNote = document.querySelector(`.learn-piano [data-note="${currentNote}4"]`) ?
                `${currentNote}4` : `${currentNote}5`;
            keysWithOctaves.push(fallbackNote);
        }
    }

    return keysWithOctaves;
}


function clearPianoHighlights() {
    const learnPianoKeys = document.querySelectorAll('.learn-piano .key');
    learnPianoKeys.forEach(key => {
        key.classList.remove('highlighted', 'root-note');
    });

    const highlightedNotes = document.getElementById('highlightedNotes');
    highlightedNotes.textContent = 'None';
}

// Animation state for Learn tab
let learnTabAnimation = null;

// Play a chord (multiple notes simultaneously or with animation for proper chords)
function playChord(noteNames, duration = 2.0, forceAnimation = false) {
    if (!noteNames || noteNames.length === 0) return;

    // Cancel any ongoing animation
    cancelLearnTabAnimation();

    // Use the same octave mapping as highlighting for consistency
    const keysWithOctaves = mapChordNotesToOctaves(noteNames);

    // Check if this is a proper chord or just selected notes
    const isProperChord = forceAnimation || isValidChordFromNotes(noteNames);

    console.log(`Playing chord: [${noteNames.join(', ')}] -> [${keysWithOctaves.join(', ')}], isProperChord: ${isProperChord}`);

    if (isProperChord && noteNames.length >= 3) {
        // Play full animation: individual notes → full chord
        playChordWithAnimation(keysWithOctaves);
    } else {
        // Just play notes together
        playNotesSimultaneously(keysWithOctaves);
    }
}

// Check if the selected notes form a valid chord
function isValidChordFromNotes(noteNames) {
    if (noteNames.length < 3) return false;

    // Try to identify if these notes form a known chord
    const identifiedChord = identifyChord(noteNames);
    return identifiedChord !== null;
}

// Cancel any ongoing Learn tab animation
function cancelLearnTabAnimation() {
    if (learnTabAnimation) {
        learnTabAnimation.timeouts.forEach(timeout => {
            if (timeout) clearTimeout(timeout);
        });

        // Remove visual effects
        document.querySelectorAll('.learn-piano .key.chord-animation').forEach(key => {
            key.classList.remove('chord-animation');
        });

        learnTabAnimation = null;
        console.log('Cancelled Learn tab chord animation');
    }
}

// Play chord with full animation (individual notes then full chord)
function playChordWithAnimation(keysWithOctaves) {
    const timeouts = [];
    learnTabAnimation = { timeouts };

    // Helper function to add/remove visual feedback
    const setVisualFeedback = (notes, active, animationClass = 'chord-animation') => {
        notes.forEach(noteName => {
            let keyElement = document.querySelector(`.learn-piano [data-note="${noteName}"]`);
            if (keyElement) {
                if (active) {
                    keyElement.classList.add(animationClass);
                } else {
                    keyElement.classList.remove(animationClass);
                }
            }
        });
    };

    const individualNoteDuration = 0.6;
    const delayBetweenNotes = 400;
    const pauseBetweenSections = 300;

    console.log(`🎵 Playing chord animation for: [${keysWithOctaves.join(', ')}]`);

    // Play individual notes first
    keysWithOctaves.forEach((noteToPlay, index) => {
        const timeout = setTimeout(() => {
            if (!learnTabAnimation) return; // Animation was cancelled

            playNote(noteToPlay, individualNoteDuration);
            setVisualFeedback([noteToPlay], true);

            const clearTimeout = setTimeout(() => {
                if (!learnTabAnimation) return;
                setVisualFeedback([noteToPlay], false);
            }, individualNoteDuration * 1000);

            timeouts.push(clearTimeout);
        }, index * delayBetweenNotes);

        timeouts.push(timeout);
    });

    // Play full chord after individual notes
    const fullChordDelay = (keysWithOctaves.length * delayBetweenNotes) + pauseBetweenSections;
    const finalTimeout = setTimeout(() => {
        if (!learnTabAnimation) return; // Animation was cancelled

        setVisualFeedback(keysWithOctaves, true);
        keysWithOctaves.forEach(noteToPlay => playNote(noteToPlay, 1.2));

        const cleanupTimeout = setTimeout(() => {
            if (!learnTabAnimation) return;
            setVisualFeedback(keysWithOctaves, false);
            learnTabAnimation = null;
        }, 1200);

        timeouts.push(cleanupTimeout);
    }, fullChordDelay);

    timeouts.push(finalTimeout);
}

// Play notes simultaneously (for non-chord combinations)
function playNotesSimultaneously(keysWithOctaves) {
    console.log(`🎵 Playing notes simultaneously: [${keysWithOctaves.join(', ')}]`);

    // Helper function to add/remove visual feedback
    const setVisualFeedback = (notes, active) => {
        notes.forEach(noteName => {
            let keyElement = document.querySelector(`.learn-piano [data-note="${noteName}"]`);
            if (keyElement) {
                if (active) keyElement.classList.add('active');
                else keyElement.classList.remove('active');
            }
        });
    };

    setVisualFeedback(keysWithOctaves, true);
    keysWithOctaves.forEach(noteToPlay => playNote(noteToPlay, 1.0));
    setTimeout(() => setVisualFeedback(keysWithOctaves, false), 1000);
}


// Get currently highlighted notes
function getCurrentHighlightedNotes() {
    const selectedKeys = Array.from(noteCheckboxes)
        .filter(cb => cb.checked)
        .map(cb => cb.value);

    if (selectedKeys.length > 0) {
        return selectedKeys;
    }

    const rootNote = rootNoteSelect.value;
    const chordType = chordTypeSelect.value;

    if (rootNote && chordType) {
        return getChordKeys(rootNote, chordType);
    }

    return [];
}

// Sync functions for bidirectional communication
function syncToChordSelector(chordName) {
    // Cancel any ongoing animation
    cancelLearnTabAnimation();

    isSyncing = true;

    const chordMatch = chordName.match(/^([A-G]#?)(.+)$/);
    if (chordMatch) {
        const [, root, type] = chordMatch;
        rootNoteSelect.value = root;
        chordTypeSelect.value = type;

        const chordKeys = getChordKeys(root, type);
        if (chordKeys) {
            chordToKeysResult.innerHTML = chordKeys.map(key =>
                `<span class="key-badge">${key}</span>`
            ).join('');
            setTimeout(() => playChord(chordKeys, 1.5, true), 100);
        }
    }
    isSyncing = false;
}

function syncToNoteCheckboxes(chordKeys, chordName) {
    isSyncing = true;
    noteCheckboxes.forEach(checkbox => checkbox.checked = false);
    chordKeys.forEach(key => {
        const checkbox = document.querySelector(`input[data-key="${key}"]`);
        if (checkbox) checkbox.checked = true;
    });
    keysToChordResult.textContent = chordName;
    isSyncing = false;
}


// Play chord button functionality
const playChordBtn = document.getElementById('playChordBtn');

if (playChordBtn) {
    playChordBtn.addEventListener('click', () => {
        const highlightedNotes = getCurrentHighlightedNotes();
        if (highlightedNotes.length > 0) {
            playChord(highlightedNotes, 2.0);
            const icon = playChordBtn.querySelector('i');
            icon.className = 'fas fa-stop';
            playChordBtn.disabled = true;
            const totalDuration = 1000 + 300 + (highlightedNotes.length * 500) + 800 + 300 + 1000;
            setTimeout(() => {
                icon.className = 'fas fa-play';
                playChordBtn.disabled = false;
            }, totalDuration);
        } else {
            showStatus('No notes selected to play', 'warning');
        }
    });
}

// Volume controls
const volumeSlider = document.getElementById('volumeSlider');
const volumeValue = document.getElementById('volumeValue');
const muteBtn = document.getElementById('muteBtn');
let isMuted = false;
let previousVolume = 100;

if (volumeSlider) {
    volumeSlider.addEventListener('input', (e) => {
        const volume = parseInt(e.target.value);
        setVolume(volume);
        if (volumeValue) volumeValue.textContent = `${volume}%`;
        if (volume === 0) {
            isMuted = true;
            updateMuteButton(false);
        } else {
            isMuted = false;
            updateMuteButton(true);
        }
    });
}

if (muteBtn) {
    muteBtn.addEventListener('click', () => {
        if (isMuted) {
            setVolume(previousVolume);
            if (volumeSlider) volumeSlider.value = previousVolume;
            if (volumeValue) volumeValue.textContent = `${previousVolume}%`;
            isMuted = false;
            updateMuteButton(true);
        } else {
            previousVolume = parseInt(volumeSlider?.value || 100);
            setVolume(0);
            if (volumeSlider) volumeSlider.value = 0;
            if (volumeValue) volumeValue.textContent = '0%';
            isMuted = true;
            updateMuteButton(false);
        }
    });
}

function setVolume(volume) {
    if (masterGain) {
        masterGain.gain.value = (volume / 100) * 0.8;
    }
}

function updateMuteButton(hasVolume) {
    if (muteBtn) {
        const icon = muteBtn.querySelector('i');
        if (hasVolume) {
            icon.className = 'fas fa-volume-up';
            muteBtn.title = 'Mute';
        } else {
            icon.className = 'fas fa-volume-mute';
            muteBtn.title = 'Unmute';
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    initAudioContext();
    const enableAudio = () => {
        initAudioContext();
        if (audioContext && audioContext.state === 'suspended') {
            audioContext.resume();
        }
    };
    document.addEventListener('click', enableAudio, { once: true });
    document.addEventListener('keydown', enableAudio, { once: true });
    document.addEventListener('touchstart', enableAudio, { once: true });
});

if (typeof navTabs !== 'undefined') {
    navTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            if (tab.dataset.tab === 'learn' || tab.dataset.tab === 'test') {
                initAudioContext();
            }
        });
    });
}
showStatus('Ready', 'success');

// =====================================================================
// Test Tab Functionality - COMPLETED
// =====================================================================
let testState = {
    mode: 'chord-to-keys',
    currentQuestion: 0,
    totalQuestions: 10,
    score: 0,
    streak: 0,
    bestStreak: 0,
    questions: [],
    selectedNotes: new Set(),
    selectedOption: null,
    isTestActive: false,
    startTime: null,
    questionStartTime: null,
    questionTimes: [],
    correctAnswers: 0,
};

const testModeButtons = document.querySelectorAll('.test-mode-btn');
const testModeDescription = document.getElementById('testModeDescription');
const startTestBtn = document.getElementById('startTestBtn');
const submitAnswerBtn = document.getElementById('submitAnswerBtn');
const nextQuestionBtn = document.getElementById('nextQuestionBtn');
const resetTestBtn = document.getElementById('resetTestBtn');
const questionText = document.getElementById('questionText');
const questionVisual = document.getElementById('questionVisual');
const testPianoContainer = document.getElementById('testPianoContainer');
const chordOptions = document.getElementById('chordOptions');
const selectedNotesDisplay = document.getElementById('selectedNotes');
const feedbackDisplay = document.getElementById('feedbackDisplay');
const feedbackIcon = document.getElementById('feedbackIcon');
const feedbackText = document.getElementById('feedbackText');
const feedbackDetails = document.getElementById('feedbackDetails');
const currentScoreEl = document.getElementById('currentScore');
const currentStreakEl = document.getElementById('currentStreak');
const currentQuestionEl = document.getElementById('currentQuestion');
const totalQuestionsEl = document.getElementById('totalQuestions');
const statTotalQuestions = document.getElementById('statTotalQuestions');
const statCorrectAnswers = document.getElementById('statCorrectAnswers');
const statAccuracy = document.getElementById('statAccuracy');
const statBestStreak = document.getElementById('statBestStreak');
const statAvgTime = document.getElementById('statAvgTime');
const questionsCountSelect = document.getElementById('questionsCount');
const chordTypeCheckboxes = document.querySelectorAll('.chord-type-options input[type="checkbox"]');
const testPianoKeys = document.querySelectorAll('.test-piano .key');
const optionButtons = document.querySelectorAll('.option-btn');

testModeButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        if (testState.isTestActive) return;
        testModeButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        testState.mode = btn.dataset.mode;
        updateTestModeDescription();
    });
});

function updateTestModeDescription() {
    testModeDescription.textContent = testState.mode === 'chord-to-keys'
        ? 'Play the correct notes for the given chord'
        : 'Identify the chord from the given notes';
}

testPianoKeys.forEach(key => {
    key.addEventListener('click', () => {
        if (!testState.isTestActive || testState.mode !== 'chord-to-keys') return;

        const noteKey = key.dataset.key; // e.g., "C", "D#", etc.
        const noteName = key.dataset.note; // e.g., "C4", "D#5", etc.

        // Check if this exact key is already selected
        const isThisKeySelected = key.classList.contains('selected');

        if (isThisKeySelected) {
            // If clicking the same exact key, toggle it off
            testState.selectedNotes.delete(noteKey);
            key.classList.remove('selected');
        } else {
            // Remove any other octave of the same note that might be selected
            testPianoKeys.forEach(otherKey => {
                if (otherKey.dataset.key === noteKey) {
                    otherKey.classList.remove('selected');
                }
            });

            // Add the new selection
            testState.selectedNotes.add(noteKey);
            key.classList.add('selected');
        }

        updateSelectedNotesDisplay();
        playNote(noteName, 0.5);
    });
});

// Add keyboard support for test piano
document.addEventListener('keydown', (e) => {
    if (!testState.isTestActive || testState.mode !== 'chord-to-keys') return;

    const testKeyMap = {
        'a': 'C', 'w': 'C#', 's': 'D', 'e': 'D#', 'd': 'E',
        'f': 'F', 't': 'F#', 'g': 'G', 'y': 'G#', 'h': 'A',
        'u': 'A#', 'j': 'B'
    };

    const noteKey = testKeyMap[e.key.toLowerCase()];
    if (noteKey && !e.repeat) {
        // Find the first available key with this note (prioritize lower octave)
        const keyElement = document.querySelector(`.test-piano [data-key="${noteKey}"]`);
        if (keyElement) {
            keyElement.click(); // Trigger the click event which now handles octave deduplication
        }
    }

    // Submit answer with Enter key
    if (e.key === 'Enter' && submitAnswerBtn.style.display !== 'none') {
        submitAnswer();
    }

    // Next question with Space key
    if (e.key === ' ' && nextQuestionBtn.style.display !== 'none') {
        e.preventDefault();
        nextQuestion();
    }
});

optionButtons.forEach((btn, index) => {
    btn.addEventListener('click', () => {
        if (!testState.isTestActive || testState.mode !== 'keys-to-chord') return;

        optionButtons.forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        testState.selectedOption = index;
    });
});

function updateSelectedNotesDisplay() {
    const notes = Array.from(testState.selectedNotes).sort((a, b) => noteNames.indexOf(a) - noteNames.indexOf(b));
    selectedNotesDisplay.textContent = notes.length > 0 ? notes.join(', ') : 'None';
}

startTestBtn.addEventListener('click', startTest);
submitAnswerBtn.addEventListener('click', submitAnswer);
nextQuestionBtn.addEventListener('click', nextQuestion);
resetTestBtn.addEventListener('click', resetTest);

function startTest() {
    // Validate that at least one chord type is selected
    const enabledTypes = getEnabledChordTypes();
    if (enabledTypes.length === 0) {
        showStatus('Please select at least one chord type in the difficulty settings', 'error');
        return;
    }

    testState.isTestActive = true;
    testState.currentQuestion = 0;
    testState.score = 0;
    testState.streak = 0;
    testState.correctAnswers = 0;
    testState.questionTimes = [];
    testState.totalQuestions = parseInt(questionsCountSelect.value);
    testState.startTime = Date.now();

    generateQuestions();
    showQuestion();
    updateTestUI();

    startTestBtn.style.display = 'none';
    submitAnswerBtn.style.display = 'inline-flex';
    resetTestBtn.style.display = 'inline-flex';

    showStatus(`Test started! ${testState.totalQuestions} questions in ${testState.mode} mode`, 'success');
}

function generateQuestions() {
    testState.questions = [];
    const enabledChordTypes = getEnabledChordTypes();

    for (let i = 0; i < testState.totalQuestions; i++) {
        const rootNote = noteNames[Math.floor(Math.random() * noteNames.length)];
        const chordType = enabledChordTypes[Math.floor(Math.random() * enabledChordTypes.length)];
        const chordName = rootNote + chordType;
        const chordNotes = getChordKeys(rootNote, chordType);

        if (testState.mode === 'keys-to-chord') {
            const wrongOptions = generateWrongOptions(chordName, enabledChordTypes, noteNames);
            const allOptions = [chordName, ...wrongOptions].sort(() => Math.random() - 0.5);
            const correctIndex = allOptions.indexOf(chordName);

            // Shuffle the chord notes to make it more challenging
            const shuffledNotes = [...chordNotes].sort(() => Math.random() - 0.5);

            testState.questions.push({
                type: 'keys-to-chord',
                notes: shuffledNotes,
                correctChord: chordName,
                options: allOptions,
                correctIndex: correctIndex
            });
        } else {
            testState.questions.push({
                type: 'chord-to-keys',
                chord: chordName,
                correctNotes: chordNotes
            });
        }
    }
}

function getEnabledChordTypes() {
    const enabled = [];
    chordTypeCheckboxes.forEach(checkbox => {
        if (checkbox.checked) {
            if (checkbox.value === 'basic') enabled.push('Mj', 'Mn');
            else if (checkbox.value === 'seventh') enabled.push('Dom7', 'Mj7', 'Mn7');
            else if (checkbox.value === 'extended') enabled.push('Mj6', 'Mn6', 'Aug', 'Dim', 'Dim7');
        }
    });
    return enabled.length > 0 ? enabled : ['Mj', 'Mn'];
}

function generateWrongOptions(correctChord, chordTypes, notes) {
    const wrongOptions = new Set();
    const correctRoot = correctChord.match(/^([A-G]#?)/)[1];

    while (wrongOptions.size < 3) {
        let wrongChord;
        if (Math.random() < 0.5) {
            const wrongType = chordTypes[Math.floor(Math.random() * chordTypes.length)];
            wrongChord = correctRoot + wrongType;
        } else {
            const wrongRoot = notes[Math.floor(Math.random() * notes.length)];
            const wrongType = chordTypes[Math.floor(Math.random() * chordTypes.length)];
            wrongChord = wrongRoot + wrongType;
        }
        if (wrongChord !== correctChord) {
            wrongOptions.add(wrongChord);
        }
    }
    return Array.from(wrongOptions);
}

function showQuestion() {
    testState.questionStartTime = Date.now();
    testState.selectedNotes.clear();
    testState.selectedOption = null;

    const question = testState.questions[testState.currentQuestion];

    testPianoKeys.forEach(key => key.classList.remove('selected', 'correct', 'incorrect'));
    optionButtons.forEach(btn => btn.classList.remove('selected', 'correct', 'incorrect'));

    // Clear any previous visual note highlighting
    document.querySelectorAll('.visual-note').forEach(note => {
        note.classList.remove('correct-note');
    });

    if (question.type === 'chord-to-keys') {
        questionText.textContent = question.chord;
        questionVisual.innerHTML = '';
        testPianoContainer.style.display = '';
        chordOptions.style.display = 'none';
        updateSelectedNotesDisplay();
    } else {
        questionText.textContent = 'What chord is this?';
        questionVisual.innerHTML = question.notes.map(note => `<div class="visual-note">${note}</div>`).join('');
        testPianoContainer.style.display = 'none';
        chordOptions.style.display = 'block';

        optionButtons.forEach((btn, index) => {
            btn.textContent = question.options[index] || '';
        });
    }

    hideFeedback();
    submitAnswerBtn.style.display = 'inline-flex';
    nextQuestionBtn.style.display = 'none';
}

function submitAnswer() {
    const question = testState.questions[testState.currentQuestion];

    // Validate that an answer has been provided
    if (question.type === 'chord-to-keys' && testState.selectedNotes.size === 0) {
        showStatus('Please select at least one note before submitting', 'error');
        return;
    }

    if (question.type === 'keys-to-chord' && testState.selectedOption === null) {
        showStatus('Please select an answer before submitting', 'error');
        return;
    }

    testState.questionTimes.push(Date.now() - testState.questionStartTime);

    let isCorrect;
    let correctDetail = '';

    if (question.type === 'chord-to-keys') {
        const selected = Array.from(testState.selectedNotes).sort();
        const correct = question.correctNotes.sort();
        isCorrect = JSON.stringify(selected) === JSON.stringify(correct);
        correctDetail = `The correct notes were ${correct.join(', ')}.`;

        // Get the keys that were actually selected by the user
        const selectedKeys = Array.from(testPianoKeys).filter(key => key.classList.contains('selected'));

        // For each correct note that wasn't selected, find the nearest octave to highlight
        const correctNotesToHighlight = new Set();

        // First, mark the user's selected keys as correct or incorrect
        selectedKeys.forEach(key => {
            const noteKey = key.dataset.key;
            if (correct.includes(noteKey)) {
                key.classList.add('correct');
                correctNotesToHighlight.add(noteKey); // Track that we've shown this note
            } else {
                key.classList.add('incorrect');
            }
        });

        // For any correct notes that the user didn't select, highlight the nearest octave
        correct.forEach(noteKey => {
            if (!correctNotesToHighlight.has(noteKey)) {
                // Find the nearest octave of this note (prefer lower octaves)
                const nearestKey = document.querySelector(`.test-piano [data-key="${noteKey}"][data-note="${noteKey}4"]`) ||
                    document.querySelector(`.test-piano [data-key="${noteKey}"][data-note="${noteKey}5"]`) ||
                    document.querySelector(`.test-piano [data-key="${noteKey}"]`);

                if (nearestKey) {
                    nearestKey.classList.add('correct');
                }
            }
        });
    } else {
        isCorrect = testState.selectedOption === question.correctIndex;
        correctDetail = `The correct chord was ${question.correctChord}.`;

        optionButtons.forEach((btn, index) => {
            if (index === question.correctIndex) btn.classList.add('correct');
            else if (index === testState.selectedOption) btn.classList.add('incorrect');
        });

        // For keys-to-chord mode, highlight the correct notes in the visual display when wrong
        if (!isCorrect) {
            // Get the correct chord notes
            const correctChordNotes = getChordKeys(
                question.correctChord.match(/^([A-G]#?)/)[1],
                question.correctChord.replace(/^[A-G]#?/, '')
            );

            if (correctChordNotes) {
                // Highlight the visual notes that correspond to the correct chord
                const visualNotes = document.querySelectorAll('.visual-note');
                visualNotes.forEach(noteElement => {
                    const noteText = noteElement.textContent.trim();
                    if (correctChordNotes.includes(noteText)) {
                        noteElement.classList.add('correct-note');
                    }
                });
            }
        }
    }

    if (isCorrect) {
        testState.score += 10;
        testState.streak++;
        testState.correctAnswers++;
        if (testState.streak > testState.bestStreak) testState.bestStreak = testState.streak;
        showFeedback(true);

        // Play the correct chord as audio feedback
        if (question.type === 'chord-to-keys') {
            setTimeout(() => {
                const chordNotes = question.correctNotes.map(note => `${note}4`);
                chordNotes.forEach((note, index) => {
                    setTimeout(() => playNote(note, 0.8), index * 150);
                });
            }, 500);
        }
    } else {
        testState.streak = 0;
        showFeedback(false, correctDetail);
    }

    submitAnswerBtn.style.display = 'none';
    nextQuestionBtn.style.display = 'inline-flex';
    updateTestUI();
}

function nextQuestion() {
    testState.currentQuestion++;
    if (testState.currentQuestion >= testState.totalQuestions) {
        endTest();
    } else {
        showQuestion();
        updateTestUI();

        // Show progress feedback
        const progress = ((testState.currentQuestion + 1) / testState.totalQuestions * 100).toFixed(0);
        showStatus(`Question ${testState.currentQuestion + 1} of ${testState.totalQuestions} (${progress}%)`, 'info');
    }
}

function resetTest() {
    testState.isTestActive = false;
    testState.currentQuestion = 0;
    testState.score = 0;
    testState.streak = 0;

    questionText.textContent = 'Click "Start Test" to begin';
    questionVisual.innerHTML = '';
    testPianoContainer.style.display = '';
    chordOptions.style.display = 'none';

    hideFeedback();

    startTestBtn.style.display = 'inline-flex';
    submitAnswerBtn.style.display = 'none';
    nextQuestionBtn.style.display = 'none';
    resetTestBtn.style.display = 'none';

    testPianoKeys.forEach(key => key.classList.remove('selected', 'correct', 'incorrect'));
    optionButtons.forEach(btn => btn.classList.remove('selected', 'correct', 'incorrect'));

    updateTestUI();
}

function endTest() {
    testState.isTestActive = false;
    const totalTime = Date.now() - testState.startTime;
    const avgTime = testState.questionTimes.length > 0 ?
        testState.questionTimes.reduce((a, b) => a + b, 0) / testState.questionTimes.length : 0;
    const accuracy = testState.correctAnswers / testState.totalQuestions * 100;

    // Check for personal best
    const currentBest = localStorage.getItem('harmonyTestBest');
    const isNewBest = !currentBest || testState.score > parseInt(currentBest);
    if (isNewBest) {
        localStorage.setItem('harmonyTestBest', testState.score.toString());
    }

    questionText.textContent = 'Test Complete!';
    questionVisual.innerHTML = `
        <div class="test-results">
            <div class="result-item">
                <span class="result-label">Final Score:</span>
                <span class="result-value">${testState.score} points ${isNewBest ? '🏆' : ''}</span>
            </div>
            <div class="result-item">
                <span class="result-label">Accuracy:</span>
                <span class="result-value">${accuracy.toFixed(0)}%</span>
            </div>
            <div class="result-item">
                <span class="result-label">Best Streak:</span>
                <span class="result-value">${testState.bestStreak}</span>
            </div>
            <div class="result-item">
                <span class="result-label">Average Time:</span>
                <span class="result-value">${(avgTime / 1000).toFixed(1)}s</span>
            </div>
            ${isNewBest ? '<div class="result-item"><span class="result-label">🎉 New Personal Best!</span></div>' : ''}
        </div>
    `;

    testPianoContainer.style.display = 'none';
    chordOptions.style.display = 'none';

    hideFeedback();
    nextQuestionBtn.style.display = 'none';
    submitAnswerBtn.style.display = 'none';
    startTestBtn.style.display = 'inline-flex';
    startTestBtn.innerHTML = '<i class="fas fa-redo"></i> Try Again';
    resetTestBtn.style.display = 'none';

    updateTestUI(); // Final stat update

    // Show completion message
    const completionMessage = isNewBest ? 'New personal best! 🏆' :
        accuracy >= 80 ? 'Excellent work!' :
            accuracy >= 60 ? 'Good job!' :
                'Keep practicing!';
    showStatus(`Test completed! ${completionMessage}`, 'success');
}

function updateTestUI() {
    currentScoreEl.textContent = testState.score;
    currentStreakEl.textContent = testState.streak;
    currentQuestionEl.textContent = testState.isTestActive ? testState.currentQuestion + 1 : 1;
    totalQuestionsEl.textContent = testState.totalQuestions;

    // Update progress bar
    const progressBar = document.getElementById('testProgressBar');
    if (progressBar && testState.isTestActive) {
        const progress = ((testState.currentQuestion + 1) / testState.totalQuestions) * 100;
        progressBar.style.width = `${progress}%`;
    } else if (progressBar) {
        progressBar.style.width = '0%';
    }

    // Update stats card
    statTotalQuestions.textContent = testState.totalQuestions;
    statCorrectAnswers.textContent = testState.correctAnswers;
    const accuracy = testState.currentQuestion > 0 ? ((testState.correctAnswers / (testState.currentQuestion + (testState.isTestActive ? 0 : 1))) * 100).toFixed(0) : 0;
    statAccuracy.textContent = `${accuracy}%`;
    statBestStreak.textContent = testState.bestStreak;

    if (testState.questionTimes.length > 0) {
        const avgTime = testState.questionTimes.reduce((a, b) => a + b, 0) / testState.questionTimes.length;
        statAvgTime.textContent = `${(avgTime / 1000).toFixed(1)}s`;
    } else {
        statAvgTime.textContent = '0s';
    }

    // Display personal best if available
    const personalBest = localStorage.getItem('harmonyTestBest');
    if (personalBest) {
        const bestScoreElement = document.getElementById('personalBest');
        if (bestScoreElement) {
            bestScoreElement.textContent = personalBest;
        }
    }
}


function showFeedback(isCorrect, details = '') {
    feedbackDisplay.className = 'feedback-display'; // Reset classes
    if (isCorrect) {
        feedbackDisplay.classList.add('correct');
        feedbackIcon.innerHTML = '<i class="fas fa-check-circle"></i>';
        feedbackText.textContent = 'Correct!';
        feedbackDetails.textContent = `+10 points! Your streak is now ${testState.streak}.`;
    } else {
        feedbackDisplay.classList.add('incorrect');
        feedbackIcon.innerHTML = '<i class="fas fa-times-circle"></i>';
        feedbackText.textContent = 'Incorrect!';
        feedbackDetails.textContent = details;
    }
    feedbackDisplay.style.display = 'block';
}

function hideFeedback() {
    feedbackDisplay.style.display = 'none';
}

// Initial UI setup for test tab
updateTestModeDescription();
resetTest();

// Debug function to test piano key highlighting
window.testPianoHighlight = function () {
    console.log('Testing piano key highlighting...');
    const keys = document.querySelectorAll('.test-piano .key');
    console.log('Found', keys.length, 'keys');

    keys.forEach((key, index) => {
        if (index < 3) {
            key.classList.add('correct');
            console.log('Added correct to', key.dataset.key);
        } else if (index < 6) {
            key.classList.add('incorrect');
            console.log('Added incorrect to', key.dataset.key);
        }
    });
};

// Initialize personal best display
document.addEventListener('DOMContentLoaded', () => {
    const personalBest = localStorage.getItem('harmonyTestBest');
    const bestScoreElement = document.getElementById('personalBest');
    if (bestScoreElement && personalBest) {
        bestScoreElement.textContent = personalBest;
    }

    // Clear best score functionality
    const clearBestBtn = document.getElementById('clearBestBtn');
    if (clearBestBtn) {
        clearBestBtn.addEventListener('click', () => {
            if (confirm('Are you sure you want to clear your personal best score?')) {
                localStorage.removeItem('harmonyTestBest');
                const bestScoreElement = document.getElementById('personalBest');
                if (bestScoreElement) {
                    bestScoreElement.textContent = '0';
                }
                showStatus('Personal best score cleared', 'success');
            }
        });
    }
});
// ==========================================================================
// FSM Parser Interface
// ==========================================================================

let fsmData = null;
let fsmNetwork = null;

function initParserInterface() {
    const parseFsmBtn = document.getElementById('parseFsmBtn');
    const parserStatus = document.getElementById('parserStatus');

    if (parseFsmBtn) {
        parseFsmBtn.addEventListener('click', parseFsmFile);
    }
}

async function parseFsmFile() {
    const parseFsmBtn = document.getElementById('parseFsmBtn');
    const parserStatus = document.getElementById('parserStatus');
    const statusText = parserStatus.querySelector('.status-text');

    // Update UI to loading state
    parseFsmBtn.disabled = true;
    parserStatus.className = 'parser-status loading';
    statusText.textContent = 'Parsing FSM file...';

    try {
        const response = await fetch('/parse_fsm');
        const data = await response.json();

        if (data.success) {
            fsmData = data;

            // Update status
            parserStatus.className = 'parser-status success';
            statusText.textContent = 'FSM parsed successfully';

            // Display results
            displayGrammar(JSON.parse(data.grammar));
            displayParsingTable(JSON.parse(data.parsing_table));
            displayFirstFollowSets(JSON.parse(data.first_follow));
            displayFsmVisualization(data.analysis.visualization_data);
            displayParseTree(data.parse_tree);
            displayTokens(data.tokens);

        } else {
            throw new Error(data.error || 'Unknown parsing error');
        }

    } catch (error) {
        console.error('FSM parsing error:', error);
        parserStatus.className = 'parser-status error';
        statusText.textContent = `Error: ${error.message}`;

        // Clear displays
        clearParserDisplays();
    } finally {
        parseFsmBtn.disabled = false;
    }
}

function displayGrammar(grammar) {
    const container = document.getElementById('grammarDisplay');

    // Display grammar rules format
    let tableHtml = '<table><thead><tr><th>Non-Terminal</th><th>Production Rules</th></tr></thead><tbody>';

    Object.entries(grammar).forEach(([nonTerminal, productions]) => {
        const productionStr = Array.isArray(productions) ? productions.join(' | ') : productions;
        tableHtml += `<tr><td><strong>${nonTerminal}</strong></td><td>${productionStr}</td></tr>`;
    });

    tableHtml += '</tbody></table>';
    container.innerHTML = tableHtml;
}

function displayParsingTable(parsingTable) {
    const container = document.getElementById('parsingTableDisplay');

    // Handle LL(1) parsing table format
    const nonTerminals = new Set();
    const terminals = new Set();

    Object.keys(parsingTable).forEach(key => {
        const [nt, t] = key.split(',');
        if (nt && t) {
            nonTerminals.add(nt);
            terminals.add(t);
        }
    });

    const ntArray = Array.from(nonTerminals).sort();
    const tArray = Array.from(terminals).sort();

    if (ntArray.length === 0 || tArray.length === 0) {
        container.innerHTML = '<div class="empty-message"><i class="fas fa-exclamation-triangle"></i><p>Invalid parsing table format</p></div>';
        return;
    }

    // Create LL(1) parsing table
    let tableHtml = '<table><thead><tr><th>Non-Terminal</th>';
    tArray.forEach(terminal => {
        tableHtml += `<th>${terminal}</th>`;
    });
    tableHtml += '</tr></thead><tbody>';

    ntArray.forEach(nt => {
        tableHtml += `<tr><td><strong>${nt}</strong></td>`;
        tArray.forEach(terminal => {
            const key = `${nt},${terminal}`;
            const production = parsingTable[key];
            if (production) {
                const productionStr = Array.isArray(production) ? production.join(' ') : production;
                tableHtml += `<td>${productionStr}</td>`;
            } else {
                tableHtml += '<td class="empty">—</td>';
            }
        });
        tableHtml += '</tr>';
    });

    tableHtml += '</tbody></table>';
    container.innerHTML = tableHtml;
}

function displayFirstFollowSets(firstFollow) {
    const container = document.getElementById('firstFollowDisplay');

    let html = '<div class="set-section"><h4>FIRST Sets</h4>';
    Object.entries(firstFollow.FIRST).forEach(([symbol, set]) => {
        html += `<div class="set-item">
            <div class="set-item-name">${symbol}</div>
            <div class="set-item-values">`;
        set.forEach(value => {
            html += `<span class="set-value">${value}</span>`;
        });
        html += '</div></div>';
    });
    html += '</div>';

    html += '<div class="set-section"><h4>FOLLOW Sets</h4>';
    Object.entries(firstFollow.FOLLOW).forEach(([symbol, set]) => {
        html += `<div class="set-item">
            <div class="set-item-name">${symbol}</div>
            <div class="set-item-values">`;
        set.forEach(value => {
            html += `<span class="set-value">${value}</span>`;
        });
        html += '</div></div>';
    });
    html += '</div>';

    container.innerHTML = html;
}

function displayFsmVisualization(visualizationData) {
    const container = document.getElementById('fsmVisualization');

    if (!visualizationData || !visualizationData.nodes) {
        container.innerHTML = '<div class="empty-message"><i class="fas fa-project-diagram"></i><p>No visualization data available</p></div>';
        return;
    }

    // Prepare nodes for vis.js
    const nodes = visualizationData.nodes.map(node => ({
        id: node.id,
        label: node.is_start ? 'START' : (node.name || `State ${node.id}`),
        color: {
            background: node.is_start ? '#10b981' : (node.is_chord ? '#6366f1' : '#f3f4f6'),
            border: node.is_start ? '#059669' : (node.is_chord ? '#4f46e5' : '#d1d5db'),
            highlight: {
                background: node.is_start ? '#34d399' : (node.is_chord ? '#818cf8' : '#e5e7eb'),
                border: node.is_start ? '#10b981' : (node.is_chord ? '#6366f1' : '#9ca3af')
            }
        },
        font: {
            color: node.is_start || node.is_chord ? 'white' : '#374151',
            size: 12,
            face: 'Inter'
        },
        shape: 'box',
        margin: 10,
        borderWidth: 2
    }));

    // Prepare edges for vis.js
    const edges = visualizationData.edges.map(edge => ({
        from: edge.from,
        to: edge.to,
        label: edge.label,
        color: {
            color: edge.has_dot ? '#f59e0b' : '#6b7280',
            highlight: '#374151'
        },
        font: {
            color: '#374151',
            size: 10,
            face: 'Fira Code'
        },
        arrows: {
            to: {
                enabled: true,
                scaleFactor: 0.8
            }
        },
        smooth: {
            type: 'curvedCW',
            roundness: 0.2
        }
    }));

    // Create network
    const data = { nodes: new vis.DataSet(nodes), edges: new vis.DataSet(edges) };
    const options = {
        layout: {
            hierarchical: {
                enabled: false
            }
        },
        physics: {
            enabled: true,
            stabilization: { iterations: 100 },
            barnesHut: {
                gravitationalConstant: -2000,
                centralGravity: 0.3,
                springLength: 95,
                springConstant: 0.04,
                damping: 0.09
            }
        },
        interaction: {
            dragNodes: true,
            dragView: true,
            zoomView: true
        },
        nodes: {
            borderWidth: 2,
            shadow: true
        },
        edges: {
            width: 2,
            shadow: true
        }
    };

    // Clear container and create network
    container.innerHTML = '';
    fsmNetwork = new vis.Network(container, data, options);

    // Add click handler for nodes
    fsmNetwork.on('click', function (params) {
        if (params.nodes.length > 0) {
            const nodeId = params.nodes[0];
            const node = visualizationData.nodes.find(n => n.id === nodeId);
            if (node && node.name && node.name !== 'START') {
                // Highlight chord on piano if in analyze tab
                highlightChordOnPiano(node.name);
            }
        }
    });
}

function displayParseTree(parseTree) {
    const container = document.getElementById('parseTreeDisplay');

    if (!parseTree) {
        container.innerHTML = '<div class="empty-message"><i class="fas fa-sitemap"></i><p>No parse tree available</p></div>';
        return;
    }

    function renderNode(node, depth = 0) {
        const indent = '  '.repeat(depth);
        const nodeClass = node.type === 'EPSILON' ? 'epsilon' :
            ['DIGIT', 'KEY', 'ACCENT', 'CHORD_TYPE', 'SPACE', 'DOT', 'NEWLINE', 'START'].includes(node.type) ? 'terminal' : 'non-terminal';

        let html = `<div class="tree-node ${nodeClass}" style="margin-left: ${depth * 20}px">
            ${indent}${node.type}: "${node.value}"
        </div>`;

        if (node.children && node.children.length > 0) {
            html += '<div class="tree-children">';
            node.children.forEach(child => {
                html += renderNode(child, depth + 1);
            });
            html += '</div>';
        }

        return html;
    }

    container.innerHTML = renderNode(parseTree);
}

function displayTokens(tokens) {
    const container = document.getElementById('tokensDisplay');

    if (!tokens || tokens.length === 0) {
        container.innerHTML = '<div class="empty-message"><i class="fas fa-tags"></i><p>No tokens available</p></div>';
        return;
    }

    let html = '';
    tokens.forEach(token => {
        const displayValue = token.value === '\n' ? '\\n' :
            token.value === ' ' ? '␣' :
                token.value || 'ε';

        html += `<div class="token-item">
            <span class="token-type">${token.type}</span>
            <span class="token-value">${displayValue}</span>
            <span class="token-position">(${token.line}:${token.column})</span>
        </div>`;
    });

    container.innerHTML = html;
}

function clearParserDisplays() {
    const displays = [
        'grammarDisplay',
        'parsingTableDisplay',
        'firstFollowDisplay',
        'fsmVisualization',
        'parseTreeDisplay',
        'tokensDisplay'
    ];

    displays.forEach(id => {
        const element = document.getElementById(id);
        if (element) {
            element.innerHTML = '<div class="empty-message"><i class="fas fa-exclamation-triangle"></i><p>Parsing failed</p></div>';
        }
    });
}

function highlightChordOnPiano(chordName) {
    // This function can be called from FSM visualization to highlight chords
    // Implementation would depend on the current tab and piano availability
    console.log(`Highlighting chord: ${chordName}`);
}

// Initialize parser interface when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    initParserInterface();
});