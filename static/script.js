// ChordFlow - Advanced Music Analysis Studio
// Modern JavaScript with ES6+ features and enhanced UX

class ChordFlowApp {
    constructor() {
        this.socket = io();
        this.currentView = 'studio';
        this.theme = localStorage.getItem('chordflow-theme') || 'dark';
        this.color = localStorage.getItem('chordflow-color') || 'blue';
        this.volume = parseFloat(localStorage.getItem('chordflow-volume')) || 0.8;

        // Audio context and synthesis
        this.audioContext = null;
        this.masterGain = null;
        this.pianoInstrument = null;
        this.activeNotes = new Map();
        this.soundFontLoaded = false;

        // MIDI
        this.midiAccess = null;
        this.connectedDevices = new Set();

        // Playback state
        this.currentFile = null;
        this.isPlaying = false;
        this.isPaused = false;
        this.duration = 0;
        this.position = 0;

        // Chord detection
        this.chordHistory = [];
        this.currentChord = null;
        this.pressedKeys = new Set();

        // Practice mode
        this.practiceMode = 'chord-to-keys';
        this.practiceStats = {
            totalQuestions: 0,
            correctAnswers: 0,
            bestStreak: 0,
            currentStreak: 0,
            averageTime: 0,
            highScore: 0
        };

        this.init();
    }

    async init() {
        this.setupTheme();
        this.setupEventListeners();
        this.setupSocketHandlers();
        await this.initAudio();
        await this.initMIDI();
        this.loadPracticeStats();
        this.showNotification('Welcome to ChordFlow!', 'ChordFlow is ready to analyze your music', 'success');
    }

    // Theme Management
    setupTheme() {
        document.documentElement.setAttribute('data-theme', this.theme);
        document.documentElement.setAttribute('data-color', this.color);

        const themeBtn = document.getElementById('themeBtn');
        const colorPreview = document.querySelector('.color-preview');

        if (themeBtn) {
            themeBtn.innerHTML = this.theme === 'dark' ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
        }

        if (colorPreview) {
            colorPreview.style.background = `hsl(var(--primary-hue), 85%, 60%)`;
        }
    }

    toggleTheme() {
        this.theme = this.theme === 'dark' ? 'light' : 'dark';
        localStorage.setItem('chordflow-theme', this.theme);
        this.setupTheme();

        // Animate theme change
        document.body.style.transition = 'all 0.3s ease';
        setTimeout(() => {
            document.body.style.transition = '';
        }, 300);

        this.showNotification('Theme Changed', `Switched to ${this.theme} mode`, 'info');
    }

    setColor(color) {
        this.color = color;
        localStorage.setItem('chordflow-color', color);
        document.documentElement.setAttribute('data-color', color);

        const colorPreview = document.querySelector('.color-preview');
        if (colorPreview) {
            colorPreview.style.background = `hsl(var(--primary-hue), 85%, 60%)`;
        }

        this.showNotification('Color Changed', `Applied ${color} theme`, 'info');
    }

    // Event Listeners
    setupEventListeners() {
        // Navigation
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', () => this.switchView(item.dataset.view));
        });

        // Theme controls
        const themeBtn = document.getElementById('themeBtn');
        if (themeBtn) {
            themeBtn.addEventListener('click', () => this.toggleTheme());
        }

        const colorBtn = document.getElementById('colorBtn');
        const colorPalette = document.getElementById('colorPalette');
        if (colorBtn && colorPalette) {
            colorBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                colorPalette.classList.toggle('show');
            });

            document.addEventListener('click', (e) => {
                if (!colorBtn.contains(e.target) && !colorPalette.contains(e.target)) {
                    colorPalette.classList.remove('show');
                }
            });

            colorPalette.querySelectorAll('.color-option').forEach(option => {
                option.addEventListener('click', () => {
                    this.setColor(option.dataset.color);
                    colorPalette.classList.remove('show');
                });
            });
        }

        // Sidebar toggle
        const sidebarToggle = document.getElementById('sidebarToggle');
        const sidebar = document.querySelector('.sidebar');
        if (sidebarToggle && sidebar) {
            sidebarToggle.addEventListener('click', () => {
                sidebar.classList.toggle('collapsed');
            });
        }

        // File upload
        this.setupFileUpload();

        // Piano
        this.setupPiano();

        // Player controls
        this.setupPlayerControls();

        // Theory tools
        this.setupTheoryTools();

        // Practice mode
        this.setupPracticeMode();

        // Volume control
        this.setupVolumeControl();

        // Clear history button
        this.setupClearHistory();

        // Keyboard shortcuts
        this.setupKeyboardShortcuts();
    }

    setupFileUpload() {
        const uploadZone = document.getElementById('uploadZone');
        const fileInput = document.getElementById('fileInput');
        const browseBtn = document.querySelector('.browse-btn');

        if (uploadZone && fileInput) {
            uploadZone.addEventListener('click', () => fileInput.click());

            uploadZone.addEventListener('dragover', (e) => {
                e.preventDefault();
                uploadZone.classList.add('dragover');
            });

            uploadZone.addEventListener('dragleave', () => {
                uploadZone.classList.remove('dragover');
            });

            uploadZone.addEventListener('drop', (e) => {
                e.preventDefault();
                uploadZone.classList.remove('dragover');
                const files = e.dataTransfer.files;
                if (files.length > 0) {
                    this.handleFileUpload(files[0]);
                }
            });

            fileInput.addEventListener('change', (e) => {
                if (e.target.files.length > 0) {
                    this.handleFileUpload(e.target.files[0]);
                }
            });
        }

        if (browseBtn) {
            browseBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                fileInput.click();
            });
        }
    }

    async handleFileUpload(file) {
        if (!file.name.toLowerCase().match(/\.(mid|midi)$/)) {
            this.showNotification('Invalid File', 'Please select a MIDI file (.mid or .midi)', 'error');
            return;
        }

        this.showLoading('Uploading file...');

        const formData = new FormData();
        formData.append('file', file);

        try {
            const response = await fetch('/upload', {
                method: 'POST',
                body: formData
            });

            const data = await response.json();

            if (data.success) {
                this.currentFile = data.filename;
                this.duration = data.duration;
                this.updateTrackInfo(data.filename, data.duration);
                this.showPlayerSection();
                this.showNotification('File Uploaded', `Successfully loaded ${data.filename}`, 'success');
            } else {
                this.showNotification('Upload Failed', data.error, 'error');
            }
        } catch (error) {
            this.showNotification('Upload Error', error.message, 'error');
        } finally {
            this.hideLoading();
        }
    }

    updateTrackInfo(filename, duration) {
        const trackName = document.getElementById('trackName');
        const trackDuration = document.getElementById('trackDuration');
        const totalTime = document.getElementById('totalTime');

        if (trackName) trackName.textContent = filename;
        if (trackDuration) trackDuration.textContent = this.formatTime(duration);
        if (totalTime) totalTime.textContent = this.formatTime(duration);
    }

    showPlayerSection() {
        const playerSection = document.getElementById('playerSection');
        if (playerSection) {
            playerSection.style.display = 'block';
            playerSection.style.animation = 'fadeIn 0.5s ease';
        }
    }

    setupPlayerControls() {
        const playPauseBtn = document.getElementById('playPauseBtn');
        const resetBtn = document.getElementById('resetBtn');
        const progressTrack = document.getElementById('progressTrack');

        if (playPauseBtn) {
            playPauseBtn.addEventListener('click', () => this.togglePlayback());
        }

        if (resetBtn) {
            resetBtn.addEventListener('click', () => this.resetPlayback());
        }

        if (progressTrack) {
            progressTrack.addEventListener('click', (e) => this.seekToPosition(e));
        }
    }

    async togglePlayback() {
        if (!this.currentFile) return;

        try {
            if (this.isPlaying) {
                await this.pausePlayback();
            } else {
                await this.startPlayback();
            }
        } catch (error) {
            this.showNotification('Playback Error', error.message, 'error');
        }
    }

    async startPlayback() {
        const response = await fetch(`/play/${this.currentFile}`);
        const data = await response.json();

        if (data.success) {
            this.isPlaying = true;
            this.isPaused = false;
            this.updatePlayerButtons();
            this.showNotification('Playing', 'Playback started', 'info');
        } else {
            throw new Error(data.error);
        }
    }

    async pausePlayback() {
        const response = await fetch('/pause');
        const data = await response.json();

        if (data.success) {
            this.isPlaying = false;
            this.isPaused = true;
            this.updatePlayerButtons();
            this.showNotification('Paused', 'Playback paused', 'info');
        } else {
            throw new Error(data.error);
        }
    }

    async resetPlayback() {
        try {
            // If currently playing or paused, stop first
            if (this.isPlaying || this.isPaused) {
                const response = await fetch('/stop');
                const data = await response.json();

                if (!data.success) {
                    throw new Error(data.error);
                }
            }

            // Reset state to initial
            this.isPlaying = false;
            this.isPaused = false;
            this.position = 0;
            this.updatePlayerButtons();
            this.updateProgress(0);
            this.showNotification('Reset', 'Player reset to beginning', 'info');
        } catch (error) {
            this.showNotification('Reset Error', error.message, 'error');
        }
    }

    updatePlayerButtons() {
        const playPauseBtn = document.getElementById('playPauseBtn');
        const resetBtn = document.getElementById('resetBtn');

        if (playPauseBtn) {
            const icon = playPauseBtn.querySelector('i');
            if (this.isPlaying) {
                icon.className = 'fas fa-pause';
            } else {
                icon.className = 'fas fa-play';
            }
        }

        if (resetBtn) {
            // Show reset button only when playing or paused
            if (this.isPlaying || this.isPaused) {
                resetBtn.style.display = 'flex';
            } else {
                resetBtn.style.display = 'none';
            }
        }
    }

    seekToPosition(e) {
        if (!this.currentFile || !this.duration) return;

        const rect = e.currentTarget.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const percentage = (clickX / rect.width) * 100;
        const seekTime = (percentage / 100) * this.duration;

        this.updateProgress(percentage);

        fetch('/seek', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                filename: this.currentFile,
                position: seekTime
            })
        });
    }

    updateProgress(percentage) {
        const progressFill = document.getElementById('progressFill');
        const progressHandle = document.getElementById('progressHandle');
        const currentTime = document.getElementById('currentTime');

        if (progressFill) progressFill.style.width = `${percentage}%`;
        if (progressHandle) progressHandle.style.left = `${percentage}%`;
        if (currentTime) {
            const time = (percentage / 100) * this.duration;
            currentTime.textContent = this.formatTime(time);
        }
    }

    // Piano Setup
    setupPiano() {
        const pianoKeys = document.querySelectorAll('.piano-key');

        pianoKeys.forEach(key => {
            key.addEventListener('mousedown', (e) => {
                e.preventDefault();
                this.pressKey(key);
            });

            key.addEventListener('mouseup', () => this.releaseKey(key));
            key.addEventListener('mouseleave', () => this.releaseKey(key));

            // Touch events for mobile
            key.addEventListener('touchstart', (e) => {
                e.preventDefault();
                this.pressKey(key);
            });

            key.addEventListener('touchend', (e) => {
                e.preventDefault();
                this.releaseKey(key);
            });
        });
    }

    pressKey(keyElement) {
        const note = keyElement.dataset.note;
        if (!note || this.pressedKeys.has(note)) return;

        this.pressedKeys.add(note);
        keyElement.classList.add('active');

        // Play audio
        this.playNote(note);

        // Send to server for chord detection
        this.socket.emit('press_key', { key: note });

        // Update last played note
        this.updateLastPlayedNote(note);

        // Visual feedback
        this.animateKeyPress(keyElement);
    }

    releaseKey(keyElement) {
        const note = keyElement.dataset.note;
        if (!note) return;

        this.pressedKeys.delete(note);
        keyElement.classList.remove('active');

        // Stop audio
        this.stopNote(note);
    }

    animateKeyPress(keyElement) {
        keyElement.style.transform = 'scale(0.95)';
        setTimeout(() => {
            keyElement.style.transform = '';
        }, 100);
    }

    updateLastPlayedNote(note) {
        const lastNoteElement = document.getElementById('lastPlayedNote');
        if (lastNoteElement) {
            lastNoteElement.textContent = note;
            lastNoteElement.style.animation = 'none';
            setTimeout(() => {
                lastNoteElement.style.animation = 'pulse 0.5s ease';
            }, 10);
        }
    }

    // Audio System
    async initAudio() {
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            this.masterGain = this.audioContext.createGain();
            this.masterGain.gain.value = this.volume;
            this.masterGain.connect(this.audioContext.destination);

            if (this.audioContext.state === 'suspended') {
                await this.audioContext.resume();
            }

            await this.loadSoundFont();
        } catch (error) {
            console.warn('Audio initialization failed:', error);
            this.showNotification('Audio Warning', 'Audio system may not work properly', 'warning');
        }
    }

    async loadSoundFont() {
        try {
            if (typeof Soundfont !== 'undefined') {
                this.pianoInstrument = await Soundfont.instrument(this.audioContext, 'acoustic_grand_piano', {
                    destination: this.masterGain
                });
                this.soundFontLoaded = true;
                console.log('✅ SoundFont loaded successfully');
            }
        } catch (error) {
            console.warn('SoundFont loading failed, using fallback:', error);
            this.soundFontLoaded = false;
        }
    }

    playNote(note, duration = 1.0) {
        if (!this.audioContext) return;

        if (this.soundFontLoaded && this.pianoInstrument) {
            this.playSoundFontNote(note, duration);
        } else {
            this.playOscillatorNote(note, duration);
        }
    }

    playSoundFontNote(note, duration) {
        try {
            const now = this.audioContext.currentTime;
            const player = this.pianoInstrument.play(note, now, { duration });
            this.activeNotes.set(note, { player, stopTime: now + duration });

            setTimeout(() => this.activeNotes.delete(note), duration * 1000 + 200);
        } catch (error) {
            console.warn('SoundFont playback failed:', error);
            this.playOscillatorNote(note, duration);
        }
    }

    playOscillatorNote(note, duration) {
        const frequency = this.getNoteFrequency(note);
        if (!frequency) return;

        const now = this.audioContext.currentTime;
        const gainNode = this.audioContext.createGain();
        gainNode.connect(this.masterGain);

        // Create multiple oscillators for richer sound
        const oscillators = [];
        const detunes = [-2, 0, 2];
        const gains = [0.3, 0.5, 0.2];

        detunes.forEach((detune, i) => {
            const osc = this.audioContext.createOscillator();
            osc.type = i === 1 ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(frequency, now);
            osc.detune.setValueAtTime(detune, now);

            const oscGain = this.audioContext.createGain();
            oscGain.gain.value = gains[i];

            osc.connect(oscGain).connect(gainNode);
            osc.start(now);
            osc.stop(now + duration);
            oscillators.push({ osc, oscGain });
        });

        // ADSR envelope
        gainNode.gain.setValueAtTime(0, now);
        gainNode.gain.linearRampToValueAtTime(1.0, now + 0.01);
        gainNode.gain.exponentialRampToValueAtTime(0.4, now + 0.1);
        gainNode.gain.exponentialRampToValueAtTime(0.2, now + 0.3);
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

        this.activeNotes.set(note, { oscillators, gainNode, stopTime: now + duration });
        setTimeout(() => this.activeNotes.delete(note), duration * 1000 + 200);
    }

    stopNote(note) {
        const noteData = this.activeNotes.get(note);
        if (!noteData) return;

        if (noteData.player && noteData.player.stop) {
            try {
                noteData.player.stop();
            } catch (e) {
                // Player might already be stopped
            }
        }

        if (noteData.oscillators) {
            const now = this.audioContext.currentTime;
            if (noteData.gainNode) {
                noteData.gainNode.gain.cancelScheduledValues(now);
                noteData.gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
            }

            noteData.oscillators.forEach(({ osc }) => {
                try {
                    osc.stop(now + 0.05);
                } catch (e) {
                    // Oscillator might already be stopped
                }
            });
        }

        this.activeNotes.delete(note);
    }

    getNoteFrequency(note) {
        const noteMap = {
            'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5,
            'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11
        };

        const match = note.match(/([A-G]#?)(\d+)/);
        if (!match) return null;

        const [, noteName, octave] = match;
        const noteNumber = noteMap[noteName];
        const octaveNumber = parseInt(octave);

        // Calculate frequency using A4 = 440Hz as reference
        const semitoneFromA4 = noteNumber - 9 + 12 * (octaveNumber - 4);
        return 440 * Math.pow(2, semitoneFromA4 / 12);
    }

    // MIDI System
    async initMIDI() {
        try {
            if (!navigator.requestMIDIAccess) {
                throw new Error('Web MIDI API not supported');
            }

            this.midiAccess = await navigator.requestMIDIAccess();

            this.midiAccess.inputs.forEach(input => {
                this.setupMIDIInput(input);
            });

            this.midiAccess.onstatechange = (event) => {
                this.handleMIDIStateChange(event);
            };

            this.updateMIDIStatus();
        } catch (error) {
            console.warn('MIDI initialization failed:', error);
            this.updateMIDIStatus('MIDI not available');
        }
    }

    setupMIDIInput(input) {
        input.onmidimessage = (event) => {
            const [command, note, velocity] = event.data;

            const isNoteOn = (command >= 144 && command <= 159) && velocity > 0;
            const isNoteOff = (command >= 128 && command <= 143) ||
                ((command >= 144 && command <= 159) && velocity === 0);

            if (isNoteOn || isNoteOff) {
                const noteName = this.midiNoteToName(note);

                if (isNoteOn) {
                    this.handleMIDINoteOn(noteName, velocity);
                } else {
                    this.handleMIDINoteOff(noteName);
                }
            }
        };
    }

    midiNoteToName(midiNote) {
        const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        const octave = Math.floor(midiNote / 12) - 1;
        const noteName = noteNames[midiNote % 12];
        return `${noteName}${octave}`;
    }

    handleMIDINoteOn(note, velocity) {
        // Find corresponding piano key
        let keyElement = document.querySelector(`[data-note="${note}"]`);

        // Map to visible piano range if needed
        if (!keyElement) {
            const noteWithoutOctave = note.replace(/\d+$/, '');
            keyElement = document.querySelector(`[data-note="${noteWithoutOctave}4"]`) ||
                document.querySelector(`[data-note="${noteWithoutOctave}5"]`);
        }

        if (keyElement) {
            this.pressKey(keyElement);
        }
    }

    handleMIDINoteOff(note) {
        let keyElement = document.querySelector(`[data-note="${note}"]`);

        if (!keyElement) {
            const noteWithoutOctave = note.replace(/\d+$/, '');
            keyElement = document.querySelector(`[data-note="${noteWithoutOctave}4"]`) ||
                document.querySelector(`[data-note="${noteWithoutOctave}5"]`);
        }

        if (keyElement) {
            this.releaseKey(keyElement);
        }
    }

    handleMIDIStateChange(event) {
        if (event.port.type === 'input') {
            if (event.port.state === 'connected') {
                this.connectedDevices.add(event.port.name);
            } else {
                this.connectedDevices.delete(event.port.name);
            }
            this.updateMIDIStatus();
        }
    }

    updateMIDIStatus(message = null) {
        const midiStatus = document.getElementById('midiStatus');
        if (!midiStatus) return;

        if (message) {
            midiStatus.textContent = message;
            return;
        }

        if (this.connectedDevices.size > 0) {
            const deviceName = Array.from(this.connectedDevices)[0];
            midiStatus.textContent = `Connected: ${deviceName}`;
            if (this.connectedDevices.size > 1) {
                midiStatus.textContent += ` (+${this.connectedDevices.size - 1} more)`;
            }
        } else {
            midiStatus.textContent = 'No MIDI devices';
        }
    }

    // Theory Tools
    setupTheoryTools() {
        // Notes to chord
        const noteButtons = document.querySelectorAll('.note-btn');
        noteButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                btn.classList.toggle('active');
                this.updateNotesToChord();
            });
        });

        // Setup custom dropdowns
        this.setupCustomDropdowns();
    }

    setupCustomDropdowns() {
        const customSelects = document.querySelectorAll('.custom-select');
        
        customSelects.forEach(select => {
            const trigger = select.querySelector('.select-trigger');
            const options = select.querySelector('.select-options');
            const valueSpan = select.querySelector('.select-value');
            const arrow = select.querySelector('.select-arrow');
            
            // Toggle dropdown
            trigger.addEventListener('click', (e) => {
                e.stopPropagation();
                
                // Close other dropdowns
                customSelects.forEach(otherSelect => {
                    if (otherSelect !== select) {
                        otherSelect.querySelector('.select-options').classList.remove('show');
                        otherSelect.querySelector('.select-trigger').classList.remove('active');
                    }
                });
                
                // Toggle current dropdown
                options.classList.toggle('show');
                trigger.classList.toggle('active');
            });
            
            // Handle option selection
            const optionElements = select.querySelectorAll('.select-option');
            optionElements.forEach(option => {
                option.addEventListener('click', () => {
                    const value = option.dataset.value;
                    const text = option.textContent;
                    
                    // Update display
                    valueSpan.textContent = text;
                    select.dataset.value = value;
                    
                    // Update selected state
                    optionElements.forEach(opt => opt.classList.remove('selected'));
                    option.classList.add('selected');
                    
                    // Close dropdown
                    options.classList.remove('show');
                    trigger.classList.remove('active');
                    
                    // Trigger change event
                    this.updateChordToNotes();
                });
            });
        });
        
        // Close dropdowns when clicking outside
        document.addEventListener('click', () => {
            customSelects.forEach(select => {
                select.querySelector('.select-options').classList.remove('show');
                select.querySelector('.select-trigger').classList.remove('active');
            });
        });
    }

    updateNotesToChord() {
        const activeNotes = Array.from(document.querySelectorAll('.note-btn.active'))
            .map(btn => btn.dataset.note);

        const resultElement = document.getElementById('identifiedChord');
        if (resultElement) {
            if (activeNotes.length === 0) {
                resultElement.textContent = 'Select notes above';
                // Clear chord builder when no notes selected
                this.clearChordBuilder();
            } else {
                // Enhanced chord identification logic
                const chordInfo = this.identifyChordAdvanced(activeNotes);
                resultElement.textContent = chordInfo.name || 'Unknown chord';
                
                // Auto-select in chord builder if chord is identified
                if (chordInfo.root && chordInfo.quality) {
                    this.autoSelectChordBuilder(chordInfo.root, chordInfo.quality);
                    // Also update the chord notes display
                    this.updateChordNotesDisplay(chordInfo.root, chordInfo.quality);
                } else {
                    // Clear chord builder for invalid/unknown chords
                    this.clearChordBuilder();
                }
            }
        }

        // Highlight on theory piano
        this.highlightNotesOnTheoryPiano(activeNotes);
    }

    updateChordToNotes() {
        const root = document.getElementById('rootNoteSelect')?.dataset.value;
        const quality = document.getElementById('chordQualitySelect')?.dataset.value;

        if (!root || !quality) {
            const notesElement = document.getElementById('chordNotesList');
            if (notesElement) {
                notesElement.textContent = 'Select a chord above';
            }
            this.highlightNotesOnTheoryPiano([]);
            this.clearNoteButtons();
            return;
        }

        const notes = this.getChordNotes(root, quality);
        const notesElement = document.getElementById('chordNotesList');
        if (notesElement) {
            notesElement.textContent = notes.join(', ');
        }

        // Auto-select notes in the chromatic circle
        this.autoSelectNoteButtons(notes);
        
        // Highlight on theory piano with octave distribution
        this.highlightNotesOnTheoryPiano(notes);
    }

    identifyChord(notes) {
        // Simple chord identification - can be expanded
        if (notes.length < 3) return null;

        const sortedNotes = notes.sort();
        const chordMap = {
            'C,E,G': 'C Major',
            'C,D#,G': 'C Minor',
            'D,F#,A': 'D Major',
            'D,F,A': 'D Minor',
            // Add more chord patterns...
        };

        return chordMap[sortedNotes.join(',')] || `${sortedNotes.join(', ')} chord`;
    }

    getChordNotes(root, quality) {
        const noteMap = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        const rootIndex = noteMap.indexOf(root);

        const intervals = {
            'Mj': [0, 4, 7],           // Major
            'Mn': [0, 3, 7],           // Minor
            'Dom7': [0, 4, 7, 10],     // Dominant 7th
            'Mj7': [0, 4, 7, 11],      // Major 7th
            'Mn7': [0, 3, 7, 10],      // Minor 7th
            'Aug': [0, 4, 8],          // Augmented
            'Dim': [0, 3, 6]           // Diminished
        };

        const chordIntervals = intervals[quality] || [0, 4, 7];
        return chordIntervals.map(interval => noteMap[(rootIndex + interval) % 12]);
    }

    highlightNotesOnTheoryPiano(notes) {
        // Clear previous highlights
        document.querySelectorAll('.theory-piano .piano-key').forEach(key => {
            key.classList.remove('highlighted');
        });

        if (notes.length === 0) return;

        // Distribute notes across octaves intelligently
        const distributedNotes = this.distributeNotesAcrossOctaves(notes);
        
        // Highlight distributed notes
        distributedNotes.forEach(noteWithOctave => {
            const key = document.querySelector(`.theory-piano [data-note="${noteWithOctave}"]`);
            if (key) key.classList.add('highlighted');
        });
    }

    distributeNotesAcrossOctaves(notes) {
        // Maintain chord order while distributing across octaves intelligently
        const result = [];
        const noteOrder = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        
        // Don't sort - maintain the original chord order
        let currentOctave = 4;
        let lastNoteIndex = -1;
        
        notes.forEach((note, index) => {
            const noteIndex = noteOrder.indexOf(note);
            
            // If this note comes before the previous note in chromatic order,
            // it should go to the next octave (voice leading principle)
            if (noteIndex < lastNoteIndex) {
                currentOctave = 5;
            }
            
            result.push(`${note}${currentOctave}`);
            lastNoteIndex = noteIndex;
        });

        return result;
    }

    // Enhanced chord identification with root and quality detection
    identifyChordAdvanced(notes) {
        if (notes.length < 3) return { name: null, root: null, quality: null };

        // Normalize notes (remove duplicates and sort)
        const uniqueNotes = [...new Set(notes)];
        const sortedNotes = [...uniqueNotes].sort();
        
        // Try to identify chord by analyzing intervals
        const chordInfo = this.analyzeChordIntervals(uniqueNotes);
        if (chordInfo.root && chordInfo.quality) {
            return chordInfo;
        }

        // Fallback to pattern matching
        const chordPatterns = {
            'C,E,G': { name: 'C Major', root: 'C', quality: 'Mj' },
            'C,D#,G': { name: 'C Minor', root: 'C', quality: 'Mn' },
            'C#,F,G#': { name: 'C# Major', root: 'C#', quality: 'Mj' },
            'C#,E,G#': { name: 'C# Minor', root: 'C#', quality: 'Mn' },
            'D,F#,A': { name: 'D Major', root: 'D', quality: 'Mj' },
            'D,F,A': { name: 'D Minor', root: 'D', quality: 'Mn' },
            'D#,G,A#': { name: 'D# Major', root: 'D#', quality: 'Mj' },
            'D#,F#,A#': { name: 'D# Minor', root: 'D#', quality: 'Mn' },
            'E,G#,B': { name: 'E Major', root: 'E', quality: 'Mj' },
            'E,G,B': { name: 'E Minor', root: 'E', quality: 'Mn' },
            'F,A,C': { name: 'F Major', root: 'F', quality: 'Mj' },
            'F,G#,C': { name: 'F Minor', root: 'F', quality: 'Mn' },
            'F#,A#,C#': { name: 'F# Major', root: 'F#', quality: 'Mj' },
            'F#,A,C#': { name: 'F# Minor', root: 'F#', quality: 'Mn' },
            'G,B,D': { name: 'G Major', root: 'G', quality: 'Mj' },
            'G,A#,D': { name: 'G Minor', root: 'G', quality: 'Mn' },
            'G#,C,D#': { name: 'G# Major', root: 'G#', quality: 'Mj' },
            'G#,B,D#': { name: 'G# Minor', root: 'G#', quality: 'Mn' },
            'A,C#,E': { name: 'A Major', root: 'A', quality: 'Mj' },
            'A,C,E': { name: 'A Minor', root: 'A', quality: 'Mn' },
            'A#,D,F': { name: 'A# Major', root: 'A#', quality: 'Mj' },
            'A#,C#,F': { name: 'A# Minor', root: 'A#', quality: 'Mn' },
            'B,D#,F#': { name: 'B Major', root: 'B', quality: 'Mj' },
            'B,D,F#': { name: 'B Minor', root: 'B', quality: 'Mn' },
            // 7th chords
            'C,E,G,B': { name: 'C Major 7th', root: 'C', quality: 'Mj7' },
            'C,D#,G,A#': { name: 'C Minor 7th', root: 'C', quality: 'Mn7' },
            'C,E,G,A#': { name: 'C Dominant 7th', root: 'C', quality: 'Dom7' },
            'D,F#,A,C#': { name: 'D Major 7th', root: 'D', quality: 'Mj7' },
            'D,F,A,C': { name: 'D Minor 7th', root: 'D', quality: 'Mn7' }
        };

        const pattern = sortedNotes.join(',');
        return chordPatterns[pattern] || { 
            name: null, 
            root: null, 
            quality: null 
        };
    }

    // Analyze chord intervals to identify root and quality
    analyzeChordIntervals(notes) {
        const noteOrder = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        
        // Try each note as potential root
        for (let rootNote of notes) {
            const rootIndex = noteOrder.indexOf(rootNote);
            const intervals = notes.map(note => {
                const noteIndex = noteOrder.indexOf(note);
                return (noteIndex - rootIndex + 12) % 12;
            }).sort((a, b) => a - b);

            // Check for major triad (0, 4, 7)
            if (intervals.length >= 3 && intervals.includes(0) && intervals.includes(4) && intervals.includes(7)) {
                if (intervals.length === 3) {
                    return { name: `${rootNote} Major`, root: rootNote, quality: 'Mj' };
                } else if (intervals.includes(11)) {
                    return { name: `${rootNote} Major 7th`, root: rootNote, quality: 'Mj7' };
                } else if (intervals.includes(10)) {
                    return { name: `${rootNote} Dominant 7th`, root: rootNote, quality: 'Dom7' };
                }
            }
            
            // Check for minor triad (0, 3, 7)
            if (intervals.length >= 3 && intervals.includes(0) && intervals.includes(3) && intervals.includes(7)) {
                if (intervals.length === 3) {
                    return { name: `${rootNote} Minor`, root: rootNote, quality: 'Mn' };
                } else if (intervals.includes(10)) {
                    return { name: `${rootNote} Minor 7th`, root: rootNote, quality: 'Mn7' };
                }
            }
            
            // Check for augmented triad (0, 4, 8)
            if (intervals.length === 3 && intervals.includes(0) && intervals.includes(4) && intervals.includes(8)) {
                return { name: `${rootNote} Augmented`, root: rootNote, quality: 'Aug' };
            }
            
            // Check for diminished triad (0, 3, 6)
            if (intervals.length >= 3 && intervals.includes(0) && intervals.includes(3) && intervals.includes(6)) {
                if (intervals.length === 3) {
                    return { name: `${rootNote} Diminished`, root: rootNote, quality: 'Dim' };
                } else if (intervals.includes(9)) {
                    return { name: `${rootNote} Diminished 7th`, root: rootNote, quality: 'Dim7' };
                }
            }
        }

        return { name: null, root: null, quality: null };
    }

    // Auto-select chord builder dropdowns
    autoSelectChordBuilder(root, quality) {
        const rootSelect = document.getElementById('rootNoteSelect');
        const qualitySelect = document.getElementById('chordQualitySelect');
        
        if (rootSelect) {
            rootSelect.dataset.value = root;
            const rootValueSpan = rootSelect.querySelector('.select-value');
            const rootOption = rootSelect.querySelector(`[data-value="${root}"]`);
            if (rootValueSpan && rootOption) {
                rootValueSpan.textContent = rootOption.textContent;
                // Update selected state
                rootSelect.querySelectorAll('.select-option').forEach(opt => opt.classList.remove('selected'));
                rootOption.classList.add('selected');
            }
        }
        
        if (qualitySelect) {
            qualitySelect.dataset.value = quality;
            const qualityValueSpan = qualitySelect.querySelector('.select-value');
            const qualityOption = qualitySelect.querySelector(`[data-value="${quality}"]`);
            if (qualityValueSpan && qualityOption) {
                qualityValueSpan.textContent = qualityOption.textContent;
                // Update selected state
                qualitySelect.querySelectorAll('.select-option').forEach(opt => opt.classList.remove('selected'));
                qualityOption.classList.add('selected');
            }
        }
    }

    // Update chord notes display
    updateChordNotesDisplay(root, quality) {
        if (!root || !quality) return;
        
        const notes = this.getChordNotes(root, quality);
        const notesElement = document.getElementById('chordNotesList');
        if (notesElement) {
            notesElement.textContent = notes.join(', ');
        }
    }

    // Clear chord builder selections
    clearChordBuilder() {
        const rootSelect = document.getElementById('rootNoteSelect');
        const qualitySelect = document.getElementById('chordQualitySelect');
        const notesElement = document.getElementById('chordNotesList');
        
        if (rootSelect) {
            rootSelect.dataset.value = '';
            const rootValueSpan = rootSelect.querySelector('.select-value');
            if (rootValueSpan) rootValueSpan.textContent = 'Choose root';
            rootSelect.querySelectorAll('.select-option').forEach(opt => opt.classList.remove('selected'));
        }
        
        if (qualitySelect) {
            qualitySelect.dataset.value = '';
            const qualityValueSpan = qualitySelect.querySelector('.select-value');
            if (qualityValueSpan) qualityValueSpan.textContent = 'Choose quality';
            qualitySelect.querySelectorAll('.select-option').forEach(opt => opt.classList.remove('selected'));
        }
        
        if (notesElement) notesElement.textContent = 'Select a chord above';
        
        // Also clear piano highlighting when clearing chord builder
        this.highlightNotesOnTheoryPiano([]);
    }

    // Auto-select note buttons in chromatic circle
    autoSelectNoteButtons(notes) {
        // Clear all active notes first
        document.querySelectorAll('.note-btn').forEach(btn => {
            btn.classList.remove('active');
        });

        // Activate the chord notes
        notes.forEach(note => {
            const btn = document.querySelector(`.note-btn[data-note="${note}"]`);
            if (btn) btn.classList.add('active');
        });

        // Update the identified chord display
        const resultElement = document.getElementById('identifiedChord');
        if (resultElement && notes.length > 0) {
            const chordInfo = this.identifyChordAdvanced(notes);
            resultElement.textContent = chordInfo.name || 'Unknown chord';
        }
    }

    // Clear note button selections
    clearNoteButtons() {
        document.querySelectorAll('.note-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        
        const resultElement = document.getElementById('identifiedChord');
        if (resultElement) {
            resultElement.textContent = 'Select notes above';
        }
    }

    // Practice Mode
    setupPracticeMode() {
        const gameModeButtons = document.querySelectorAll('.game-mode-btn');
        gameModeButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                gameModeButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.practiceMode = btn.dataset.mode;
            });
        });

        this.setupPracticeButton();
    }

    setupPracticeButton() {
        const startPracticeBtn = document.getElementById('startPracticeBtn');
        if (startPracticeBtn) {
            // Remove any existing event listeners by cloning the button
            const newBtn = startPracticeBtn.cloneNode(true);
            startPracticeBtn.parentNode.replaceChild(newBtn, startPracticeBtn);
            
            // Add fresh event listener
            newBtn.addEventListener('click', () => this.startPractice());
        }
    }

    startPractice() {
        this.showNotification('Practice Started', `Starting ${this.practiceMode} practice`, 'info');
        
        // Initialize practice session
        this.practiceActive = true;
        this.currentQuestion = null;
        this.questionStartTime = Date.now();
        this.practiceAnswered = false;
        this.selectedKeys = new Set();
        this.recentChords = []; // Track recent chords to avoid repetition
        
        // Setup practice piano
        this.setupPracticePiano();
        
        // Generate first question
        this.generatePracticeQuestion();
        
        // Update button to stop mode
        this.updatePracticeButton('stop');
    }

    stopPractice() {
        this.practiceActive = false;
        this.currentQuestion = null;
        this.selectedKeys = new Set();
        this.recentChords = []; // Reset recent chords tracking
        
        // Reset UI
        const questionDisplay = document.getElementById('questionDisplay');
        const practiceFeedback = document.getElementById('practiceFeedback');
        
        if (questionDisplay) questionDisplay.textContent = 'Click "Start Practice" to begin';
        if (practiceFeedback) practiceFeedback.innerHTML = '';
        
        // Clear practice piano
        this.clearPracticePiano();
        
        // Update button to start mode
        this.updatePracticeButton('start');
        
        this.showNotification('Practice Stopped', 'Practice session ended', 'info');
    }

    updatePracticeButton(mode) {
        const startBtn = document.getElementById('startPracticeBtn');
        if (!startBtn) return;

        // Remove existing event listeners by cloning
        const newBtn = startBtn.cloneNode(true);
        startBtn.parentNode.replaceChild(newBtn, startBtn);
        
        if (mode === 'start') {
            newBtn.innerHTML = '<i class="fas fa-play"></i> Start Practice';
            newBtn.addEventListener('click', () => this.startPractice());
        } else {
            newBtn.innerHTML = '<i class="fas fa-stop"></i> Stop Practice';
            newBtn.addEventListener('click', () => this.stopPractice());
        }
    }

    setupPracticePiano() {
        const practicePianoContainer = document.getElementById('practicePiano');
        if (!practicePianoContainer) return;

        if (this.practiceMode === 'chord-to-keys') {
            // Create 2-octave piano for chord-to-keys mode
            const pianoHTML = `
                <!-- First Octave (C4-B4) -->
                <div class="piano-key white" data-note="C4"><span></span></div>
                <div class="piano-key white" data-note="D4"><span></span></div>
                <div class="piano-key white" data-note="E4"><span></span></div>
                <div class="piano-key white" data-note="F4"><span></span></div>
                <div class="piano-key white" data-note="G4"><span></span></div>
                <div class="piano-key white" data-note="A4"><span></span></div>
                <div class="piano-key white" data-note="B4"><span></span></div>
                
                <!-- Second Octave (C5-B5) -->
                <div class="piano-key white" data-note="C5"><span></span></div>
                <div class="piano-key white" data-note="D5"><span></span></div>
                <div class="piano-key white" data-note="E5"><span></span></div>
                <div class="piano-key white" data-note="F5"><span></span></div>
                <div class="piano-key white" data-note="G5"><span></span></div>
                <div class="piano-key white" data-note="A5"><span></span></div>
                <div class="piano-key white" data-note="B5"><span></span></div>
                
                <!-- Black Keys First Octave -->
                <div class="piano-key black" data-note="C#4"><span></span></div>
                <div class="piano-key black" data-note="D#4"><span></span></div>
                <div class="piano-key black" data-note="F#4"><span></span></div>
                <div class="piano-key black" data-note="G#4"><span></span></div>
                <div class="piano-key black" data-note="A#4"><span></span></div>
                
                <!-- Black Keys Second Octave -->
                <div class="piano-key black" data-note="C#5"><span></span></div>
                <div class="piano-key black" data-note="D#5"><span></span></div>
                <div class="piano-key black" data-note="F#5"><span></span></div>
                <div class="piano-key black" data-note="G#5"><span></span></div>
                <div class="piano-key black" data-note="A#5"><span></span></div>
            `;
            
            practicePianoContainer.innerHTML = pianoHTML;
            practicePianoContainer.className = 'practice-piano two-octave';
            
            // Add event listeners to practice piano keys
            const practiceKeys = practicePianoContainer.querySelectorAll('.piano-key');
            practiceKeys.forEach(key => {
                key.addEventListener('click', () => this.handlePracticeKeyPress(key));
            });
        } else {
            // Hide piano for keys-to-chord mode
            practicePianoContainer.innerHTML = '';
            practicePianoContainer.className = 'practice-piano hidden';
        }
    }

    generatePracticeQuestion() {
        if (!this.practiceActive) return;

        const questionDisplay = document.getElementById('questionDisplay');
        const practiceFeedback = document.getElementById('practiceFeedback');
        
        if (practiceFeedback) practiceFeedback.innerHTML = '';
        this.clearPracticePiano();
        this.practiceAnswered = false;
        this.questionStartTime = Date.now();
        this.selectedKeys = new Set();

        // Setup piano based on mode
        this.setupPracticePiano();

        if (this.practiceMode === 'chord-to-keys') {
            // Show chord name, user plays keys
            this.currentQuestion = this.generateRandomChord();
            if (questionDisplay) {
                questionDisplay.innerHTML = `
                    <div class="question-chord">${this.currentQuestion.name}</div>
                    <div class="question-instruction">Click the piano keys to play this chord</div>
                    <div class="submit-container" id="submitContainer" style="display: none;">
                        <button class="submit-btn" id="submitAnswerBtn">
                            <i class="fas fa-check"></i>
                            Submit Answer
                        </button>
                    </div>
                `;
            }
            
            // Add submit button listener
            setTimeout(() => {
                const submitBtn = document.getElementById('submitAnswerBtn');
                if (submitBtn) {
                    submitBtn.addEventListener('click', () => this.submitPracticeAnswer());
                }
            }, 100);
        } else {
            // Show keys, user identifies chord (no piano visible)
            this.currentQuestion = this.generateRandomChord();
            
            // Shuffle the note order for display
            const shuffledNotes = [...this.currentQuestion.notes].sort(() => Math.random() - 0.5);
            
            if (questionDisplay) {
                questionDisplay.innerHTML = `
                    <div class="question-notes">${shuffledNotes.join(', ')}</div>
                    <div class="question-instruction">What chord is this?</div>
                    <div class="chord-options">
                        ${this.generateChordOptions().map(option => 
                            `<button class="chord-option-btn" data-chord="${option}">${option}</button>`
                        ).join('')}
                    </div>
                `;
            }
            
            // Add event listeners to chord option buttons
            setTimeout(() => {
                const optionBtns = document.querySelectorAll('.chord-option-btn');
                optionBtns.forEach(btn => {
                    btn.addEventListener('click', () => this.handleChordOptionClick(btn));
                });
            }, 100);
        }
    }

    generateRandomChord() {
        const roots = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        const qualities = [
            { name: 'Major', quality: 'Mj' },
            { name: 'Minor', quality: 'Mn' }
        ];
        
        let chord;
        let attempts = 0;
        const maxAttempts = 20;
        
        // Generate chord that hasn't been used recently
        do {
            const root = roots[Math.floor(Math.random() * roots.length)];
            const qualityObj = qualities[Math.floor(Math.random() * qualities.length)];
            
            const chordName = `${root} ${qualityObj.name}`;
            
            // Check if this chord was used recently
            if (!this.recentChords.includes(chordName) || attempts >= maxAttempts) {
                const notes = this.getChordNotes(root, qualityObj.quality);
                
                chord = {
                    root: root,
                    quality: qualityObj.quality,
                    name: chordName,
                    notes: notes
                };
                
                // Add to recent chords list
                this.recentChords.push(chordName);
                
                // Keep only last 5 chords to avoid repetition
                if (this.recentChords.length > 5) {
                    this.recentChords.shift();
                }
                
                break;
            }
            attempts++;
        } while (attempts < maxAttempts);
        
        return chord;
    }

    // Generate different chord interpretations using any of the notes from the question
    generateChordVariations(notes) {
        const variations = [];
        const allPossibleRoots = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        
        // For each note in the question, generate various chord types with that note as root
        for (let rootNote of notes) {
            // Generate different chord qualities for this root
            const chordTypes = [
                { name: 'Major', intervals: [0, 4, 7] },
                { name: 'Minor', intervals: [0, 3, 7] },
                { name: 'Dominant 7th', intervals: [0, 4, 7, 10] },
                { name: 'Major 7th', intervals: [0, 4, 7, 11] },
                { name: 'Minor 7th', intervals: [0, 3, 7, 10] },
                { name: 'Augmented', intervals: [0, 4, 8] },
                { name: 'Diminished', intervals: [0, 3, 6] },
                { name: 'Sus2', intervals: [0, 2, 7] },
                { name: 'Sus4', intervals: [0, 5, 7] }
            ];
            
            for (let chordType of chordTypes) {
                const chordName = `${rootNote} ${chordType.name}`;
                
                // Check if this chord shares some notes with the question
                const chordNotes = this.getNotesFromIntervals(rootNote, chordType.intervals);
                const sharedNotes = chordNotes.filter(note => notes.includes(note));
                
                // Include if it shares at least 2 notes with the question (to make it plausible)
                if (sharedNotes.length >= 2 && !variations.includes(chordName)) {
                    variations.push(chordName);
                }
            }
        }
        
        return variations;
    }

    // Helper function to get chord notes from root and intervals
    getNotesFromIntervals(rootNote, intervals) {
        const noteOrder = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        const rootIndex = noteOrder.indexOf(rootNote);
        
        return intervals.map(interval => {
            const noteIndex = (rootIndex + interval) % 12;
            return noteOrder[noteIndex];
        });
    }

    // Analyze chord with a specific root note
    analyzeChordFromRoot(notes, rootNote) {
        const noteOrder = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        const rootIndex = noteOrder.indexOf(rootNote);
        
        if (rootIndex === -1) return null;
        
        const intervals = notes.map(note => {
            const noteIndex = noteOrder.indexOf(note);
            return (noteIndex - rootIndex + 12) % 12;
        }).sort((a, b) => a - b);

        // Check for major triad (0, 4, 7)
        if (intervals.includes(0) && intervals.includes(4) && intervals.includes(7)) {
            if (intervals.length === 3) {
                return { name: `${rootNote} Major`, root: rootNote, quality: 'Mj' };
            } else if (intervals.includes(11)) {
                return { name: `${rootNote} Major 7th`, root: rootNote, quality: 'Mj7' };
            } else if (intervals.includes(10)) {
                return { name: `${rootNote} Dominant 7th`, root: rootNote, quality: 'Dom7' };
            }
        }
        
        // Check for minor triad (0, 3, 7)
        if (intervals.includes(0) && intervals.includes(3) && intervals.includes(7)) {
            if (intervals.length === 3) {
                return { name: `${rootNote} Minor`, root: rootNote, quality: 'Mn' };
            } else if (intervals.includes(10)) {
                return { name: `${rootNote} Minor 7th`, root: rootNote, quality: 'Mn7' };
            }
        }
        
        // Check for augmented triad (0, 4, 8)
        if (intervals.length === 3 && intervals.includes(0) && intervals.includes(4) && intervals.includes(8)) {
            return { name: `${rootNote} Augmented`, root: rootNote, quality: 'Aug' };
        }
        
        // Check for diminished triad (0, 3, 6)
        if (intervals.includes(0) && intervals.includes(3) && intervals.includes(6)) {
            return { name: `${rootNote} Diminished`, root: rootNote, quality: 'Dim' };
        }

        return null;
    }

    // Generate related chords (same root, different quality)
    generateRelatedChord(rootNote) {
        const qualities = ['Major', 'Minor', 'Dominant 7th', 'Major 7th', 'Minor 7th'];
        const randomQuality = qualities[Math.floor(Math.random() * qualities.length)];
        return `${rootNote} ${randomQuality}`;
    }

    generateChordOptions() {
        const correctAnswer = this.currentQuestion.name;
        const questionNotes = this.currentQuestion.notes;
        const correctRoot = this.currentQuestion.root;
        const options = [correctAnswer];
        
        // Generate one chord for each note in the question (excluding the correct root)
        const chordTypes = ['Major', 'Minor', 'Diminished', 'Augmented', 'Dominant 7th', 'Major 7th', 'Minor 7th'];
        
        for (let note of questionNotes) {
            if (note !== correctRoot && options.length < 4) {
                // Pick a random chord type for this root note
                const randomType = chordTypes[Math.floor(Math.random() * chordTypes.length)];
                const chordName = `${note} ${randomType}`;
                
                if (!options.includes(chordName)) {
                    options.push(chordName);
                }
            }
        }
        
        // If we still need more options (in case of fewer notes), add related chords
        while (options.length < 4) {
            // Generate a chord using one of the question notes as root with different quality
            const randomNote = questionNotes[Math.floor(Math.random() * questionNotes.length)];
            const randomType = chordTypes[Math.floor(Math.random() * chordTypes.length)];
            const relatedChord = `${randomNote} ${randomType}`;
            
            if (!options.includes(relatedChord)) {
                options.push(relatedChord);
            }
        }
        
        // Shuffle options
        return options.sort(() => Math.random() - 0.5);
    }

    handlePracticeKeyPress(keyElement) {
        if (!this.practiceActive || this.practiceAnswered || this.practiceMode !== 'chord-to-keys') return;

        const note = keyElement.dataset.note;
        
        // Toggle key selection
        if (keyElement.classList.contains('selected')) {
            keyElement.classList.remove('selected');
            this.selectedKeys.delete(note);
        } else {
            keyElement.classList.add('selected');
            this.selectedKeys.add(note);
            // Play note sound
            this.playNote(note, 0.5);
        }
        
        // Show/hide submit button based on selection
        const submitContainer = document.getElementById('submitContainer');
        if (submitContainer) {
            if (this.selectedKeys.size > 0) {
                submitContainer.style.display = 'block';
            } else {
                submitContainer.style.display = 'none';
            }
        }
    }

    submitPracticeAnswer() {
        if (!this.practiceActive || this.practiceAnswered || this.selectedKeys.size === 0) return;

        const selectedNotes = Array.from(this.selectedKeys).map(note => note.replace(/[45]$/, '')); // Remove octave
        const requiredNotes = this.currentQuestion.notes;
        
        this.checkPracticeAnswer(selectedNotes, requiredNotes);
    }

    handleChordOptionClick(button) {
        if (!this.practiceActive || this.practiceAnswered || this.practiceMode !== 'keys-to-chord') return;

        // Clear previous selections
        document.querySelectorAll('.chord-option-btn').forEach(btn => {
            btn.classList.remove('selected');
        });
        
        // Mark this button as selected
        button.classList.add('selected');
        
        const selectedChord = button.dataset.chord;
        const correctChord = this.currentQuestion.name;
        
        this.checkPracticeAnswer(selectedChord, correctChord);
    }

    checkPracticeAnswer(userAnswer, correctAnswer) {
        if (this.practiceAnswered) return;
        
        this.practiceAnswered = true;
        const responseTime = Date.now() - this.questionStartTime;
        
        let isCorrect = false;
        
        if (this.practiceMode === 'chord-to-keys') {
            // Check if selected notes match required notes
            const userNotes = userAnswer.sort();
            const correctNotes = correctAnswer.sort();
            isCorrect = JSON.stringify(userNotes) === JSON.stringify(correctNotes);
        } else {
            // Check if selected chord matches correct chord
            isCorrect = userAnswer === correctAnswer;
        }
        
        // Update statistics
        this.practiceStats.totalQuestions++;
        if (isCorrect) {
            this.practiceStats.correctAnswers++;
            this.practiceStats.currentStreak++;
            if (this.practiceStats.currentStreak > this.practiceStats.bestStreak) {
                this.practiceStats.bestStreak = this.practiceStats.currentStreak;
            }
        } else {
            this.practiceStats.currentStreak = 0;
        }
        
        // Update average time
        const totalTime = (this.practiceStats.averageTime * (this.practiceStats.totalQuestions - 1) + responseTime) / this.practiceStats.totalQuestions;
        this.practiceStats.averageTime = Math.round(totalTime);
        
        // Update high score (based on streak and accuracy)
        const score = this.practiceStats.bestStreak * 10 + this.practiceStats.correctAnswers;
        if (score > this.practiceStats.highScore) {
            this.practiceStats.highScore = score;
        }
        
        this.savePracticeStats();
        this.updateStatsDisplay();
        
        // Show feedback
        this.showPracticeFeedback(isCorrect, responseTime);
        
        // Highlight correct answer if wrong
        if (!isCorrect && this.practiceMode === 'chord-to-keys') {
            this.highlightCorrectKeys();
        } else if (!isCorrect && this.practiceMode === 'keys-to-chord') {
            this.highlightCorrectChordOption();
        }
        
        // Show next question button
        this.showNextQuestionButton();
    }

    showPracticeFeedback(isCorrect, responseTime) {
        const practiceFeedback = document.getElementById('practiceFeedback');
        if (!practiceFeedback) return;

        const timeInSeconds = (responseTime / 1000).toFixed(1);
        
        if (isCorrect) {
            practiceFeedback.innerHTML = `
                <div class="feedback-correct">
                    <i class="fas fa-check-circle"></i>
                    <span>Correct! (${timeInSeconds}s)</span>
                </div>
            `;
        } else {
            practiceFeedback.innerHTML = `
                <div class="feedback-incorrect">
                    <i class="fas fa-times-circle"></i>
                    <span>Incorrect. The answer was: ${this.currentQuestion.name}</span>
                </div>
            `;
        }
    }

    showNextQuestionButton() {
        const practiceFeedback = document.getElementById('practiceFeedback');
        if (!practiceFeedback) return;

        // Add next question button to existing feedback
        const nextButtonHTML = `
            <div class="next-question-container">
                <button class="next-question-btn" id="nextQuestionBtn">
                    <i class="fas fa-arrow-right"></i>
                    Next Question
                </button>
            </div>
        `;
        
        practiceFeedback.innerHTML += nextButtonHTML;
        
        // Add event listener to next question button
        const nextBtn = document.getElementById('nextQuestionBtn');
        if (nextBtn) {
            nextBtn.addEventListener('click', () => {
                if (this.practiceActive) {
                    this.generatePracticeQuestion();
                }
            });
        }
    }

    highlightCorrectKeys() {
        const practiceKeys = document.querySelectorAll('.practice-piano .piano-key');
        practiceKeys.forEach(key => {
            const note = key.dataset.note.replace('4', '');
            if (this.currentQuestion.notes.includes(note)) {
                key.classList.add('correct');
            } else if (key.classList.contains('selected')) {
                key.classList.add('incorrect');
            }
        });
    }

    highlightCorrectChordOption() {
        const optionBtns = document.querySelectorAll('.chord-option-btn');
        optionBtns.forEach(btn => {
            if (btn.dataset.chord === this.currentQuestion.name) {
                btn.classList.add('correct');
            } else if (btn.classList.contains('selected')) {
                btn.classList.add('incorrect');
            }
            // Disable all buttons after answer
            btn.disabled = true;
        });
    }

    highlightPracticeKeys(notes) {
        const practiceKeys = document.querySelectorAll('.practice-piano .piano-key');
        practiceKeys.forEach(key => {
            const note = key.dataset.note.replace('4', '');
            if (notes.includes(note)) {
                key.classList.add('highlighted');
            }
        });
    }

    clearPracticePiano() {
        const practiceKeys = document.querySelectorAll('.practice-piano .piano-key');
        practiceKeys.forEach(key => {
            key.classList.remove('selected', 'correct', 'incorrect', 'highlighted');
        });
    }

    loadPracticeStats() {
        const saved = localStorage.getItem('chordflow-practice-stats');
        if (saved) {
            this.practiceStats = { ...this.practiceStats, ...JSON.parse(saved) };
        }
        this.updateStatsDisplay();
    }

    savePracticeStats() {
        localStorage.setItem('chordflow-practice-stats', JSON.stringify(this.practiceStats));
    }

    updateStatsDisplay() {
        const elements = {
            accuracyStat: this.practiceStats.totalQuestions > 0 ?
                Math.round((this.practiceStats.correctAnswers / this.practiceStats.totalQuestions) * 100) + '%' : '0%',
            streakStat: this.practiceStats.bestStreak,
            timeStat: this.practiceStats.averageTime + 's',
            scoreStat: this.practiceStats.highScore
        };

        Object.entries(elements).forEach(([id, value]) => {
            const element = document.getElementById(id);
            if (element) element.textContent = value;
        });
    }

    // Volume Control
    setupVolumeControl() {
        const volumeSlider = document.getElementById('volumeSlider');
        if (volumeSlider) {
            volumeSlider.value = this.volume * 100;
            volumeSlider.addEventListener('input', (e) => {
                this.volume = e.target.value / 100;
                if (this.masterGain) {
                    this.masterGain.gain.value = this.volume;
                }
                localStorage.setItem('chordflow-volume', this.volume);
            });
        }
    }

    // Clear History
    setupClearHistory() {
        const clearHistoryBtn = document.getElementById('clearHistoryBtn');
        if (clearHistoryBtn) {
            clearHistoryBtn.addEventListener('click', () => {
                this.socket.emit('clear_history');
                this.chordHistory = [];
                this.updateChordHistory([]);
                this.showNotification('History Cleared', 'Chord history has been cleared', 'info');
            });
        }
    }

    // Keyboard Shortcuts
    setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            // Piano keys
            const keyMap = {
                'a': 'C4', 'w': 'C#4', 's': 'D4', 'e': 'D#4', 'd': 'E4',
                'f': 'F4', 't': 'F#4', 'g': 'G4', 'y': 'G#4', 'h': 'A4',
                'u': 'A#4', 'j': 'B4'
            };

            const note = keyMap[e.key.toLowerCase()];
            if (note && !e.repeat) {
                const keyElement = document.querySelector(`[data-note="${note}"]`);
                if (keyElement) {
                    this.pressKey(keyElement);
                }
            }

            // Global shortcuts
            if (e.ctrlKey || e.metaKey) {
                switch (e.key.toLowerCase()) {
                    case ' ':
                        e.preventDefault();
                        this.togglePlayback();
                        break;
                    case 't':
                        e.preventDefault();
                        this.toggleTheme();
                        break;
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
                    this.releaseKey(keyElement);
                }
            }
        });
    }

    // Socket Handlers
    setupSocketHandlers() {
        this.socket.on('connect', () => {
            this.updateConnectionStatus(true);
        });

        this.socket.on('disconnect', () => {
            this.updateConnectionStatus(false);
        });

        this.socket.on('chord_update', (data) => {
            this.handleChordUpdate(data);
        });

        this.socket.on('note_played', (data) => {
            this.handleNotePlayedFromServer(data);
        });

        this.socket.on('progress_update', (data) => {
            this.updateProgress((data.position / data.duration) * 100);
        });

        this.socket.on('playback_finished', () => {
            this.isPlaying = false;
            this.isPaused = false;
            this.updatePlayerButtons();
            this.updateProgress(0);
        });

        this.socket.on('history_cleared', () => {
            this.chordHistory = [];
            this.updateChordHistory([]);
        });
    }

    updateConnectionStatus(connected) {
        const statusElement = document.querySelector('.connection-status span');
        const indicator = document.querySelector('.status-indicator');

        if (statusElement) {
            statusElement.textContent = connected ? 'Connected' : 'Disconnected';
        }

        if (indicator) {
            indicator.style.background = connected ? 'var(--success)' : 'var(--error)';
        }
    }

    handleChordUpdate(data) {
        if (data.chords && data.chords.length > 0) {
            const latestChord = data.chords[data.chords.length - 1];
            this.updateCurrentChord(latestChord[0]);
        } else {
            // No active chords, show "No Chord"
            this.updateCurrentChord(null);
        }

        if (data.all_chords) {
            // Only update if the chord history has actually changed
            if (JSON.stringify(this.chordHistory) !== JSON.stringify(data.all_chords)) {
                this.updateChordHistory(data.all_chords);
            }
        }
    }

    updateCurrentChord(chord) {
        const chordNameElement = document.getElementById('currentChordName');
        const chordTypeElement = document.getElementById('currentChordType');

        if (chordNameElement) {
            if (chord && chord !== 'No Chord') {
                chordNameElement.textContent = chord;
                chordTypeElement.textContent = 'Detected';
            } else {
                chordNameElement.textContent = 'No Chord';
                chordTypeElement.textContent = '';
            }
        }
    }

    updateChordHistory(chords) {
        this.chordHistory = chords;
        const counterElement = document.getElementById('chordCounter');
        if (counterElement) {
            counterElement.textContent = `${chords.length} chords detected`;
        }

        // Update timeline visualization
        this.updateChordTimeline(chords);
    }

    updateChordTimeline(chords) {
        const timeline = document.getElementById('chordTimeline');
        if (!timeline) return;

        if (chords.length === 0) {
            timeline.innerHTML = `
                <div class="timeline-empty">
                    <i class="fas fa-music"></i>
                    <p>Play some notes to see chord progression</p>
                </div>
            `;
            return;
        }

        // Only update if we have new chords to avoid constant refreshing
        const currentChordCount = timeline.querySelectorAll('.timeline-item').length;
        if (currentChordCount === chords.length) {
            return; // No new chords, don't update
        }

        // Create timeline items - show all chords (newest first)
        const recentChords = [...chords];
        const timelineHTML = recentChords.map((chord, index) => {
            const chordName = chord[0] || 'Unknown';
            const timestamp = chord[1] ? new Date(chord[1] * 1000).toLocaleTimeString() : 'Now';

            return `
                <div class="timeline-item" style="animation-delay: ${index * 0.05}s">
                    <div class="timeline-chord">${chordName}</div>
                    <div class="timeline-time">${timestamp}</div>
                </div>
            `;
        }).join('');

        timeline.innerHTML = timelineHTML;

        // Scroll to top to show latest chord
        timeline.scrollTop = 0;
    }

    handleNotePlayedFromServer(data) {
        // Visual feedback for MIDI playback
        const note = data.note;
        const keyElement = document.querySelector(`[data-note="${note}"]`) ||
            document.querySelector(`[data-note="${note.replace(/\d+$/, '4')}"]`);

        if (keyElement) {
            keyElement.classList.add('active');
            setTimeout(() => keyElement.classList.remove('active'), 200);
        }

        this.updateLastPlayedNote(note);
        this.playNote(note, 0.5);
    }

    // View Management
    switchView(viewName) {
        // Update navigation
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.toggle('active', item.dataset.view === viewName);
        });

        // Update views
        document.querySelectorAll('.view').forEach(view => {
            view.classList.toggle('active', view.id === `${viewName}-view`);
        });

        // Update title and breadcrumb
        const titles = {
            studio: 'Music Studio',
            theory: 'Music Theory',
            practice: 'Practice Mode',
            fsm: 'FSM Parser',
            settings: 'Settings'
        };

        const viewTitle = document.getElementById('viewTitle');
        const currentView = document.getElementById('currentView');

        if (viewTitle) viewTitle.textContent = titles[viewName] || 'ChordFlow';
        if (currentView) currentView.textContent = titles[viewName] || viewName;

        this.currentView = viewName;
    }

    // Utility Functions
    formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    }

    showNotification(title, message, type = 'info') {
        const container = document.getElementById('notificationContainer');
        if (!container) return;

        const notification = document.createElement('div');
        notification.className = `notification ${type}`;

        const icons = {
            success: 'fas fa-check',
            error: 'fas fa-times',
            warning: 'fas fa-exclamation-triangle',
            info: 'fas fa-info'
        };

        notification.innerHTML = `
            <div class="notification-icon">
                <i class="${icons[type]}"></i>
            </div>
            <div class="notification-content">
                <div class="notification-title">${title}</div>
                <div class="notification-message">${message}</div>
            </div>
        `;

        container.appendChild(notification);

        // Show notification
        setTimeout(() => notification.classList.add('show'), 100);

        // Auto remove
        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 300);
        }, 4000);
    }

    showLoading(message = 'Loading...') {
        const overlay = document.getElementById('loadingOverlay');
        const text = document.querySelector('.loading-text');

        if (overlay) {
            if (text) text.textContent = message;
            overlay.classList.add('show');
        }
    }

    hideLoading() {
        const overlay = document.getElementById('loadingOverlay');
        if (overlay) {
            overlay.classList.remove('show');
        }
    }
}

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.chordFlow = new ChordFlowApp();
});

// Add some CSS animations dynamically
const style = document.createElement('style');
style.textContent = `




    @keyframes slideInUp {
        from {
            opacity: 0;
            transform: translateY(20px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    .piano-key.highlighted {
        background: linear-gradient(135deg, var(--secondary), var(--secondary-light)) !important;
        color: white !important;
        box-shadow: 0 0 20px rgba(var(--primary-hue), 70%, 50%, 0.4) !important;
    }

    @keyframes pulse {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.05); }
    }
`;
document.head.appendChild(style);