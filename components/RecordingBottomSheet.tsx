import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Modal, Dimensions } from 'react-native';
import { Audio } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';

interface RecordingBottomSheetProps {
  isVisible: boolean;
  onClose: () => void;
  onRecordingComplete: (uri: string, duration?: number) => void;
}

export function RecordingBottomSheet({ isVisible, onClose, onRecordingComplete }: RecordingBottomSheetProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recordingRef = useRef<Audio.Recording | null>(null);

  // Gérer le chrono
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isRecording) {
      interval = setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);
    } else {
      setSeconds(0);
    }
    return () => clearInterval(interval);
  }, [isRecording]);

  // Démarrer l'enregistrement à l'ouverture
  useEffect(() => {
    if (isVisible) {
      startRecording();
    } else {
      stopRecording();
    }
  }, [isVisible]);

  const startRecording = async () => {
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') return;
      
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      
      recordingRef.current = recording;
      setIsRecording(true);
    } catch (err) {
      console.error('Failed to start recording', err);
    }
  };

  const stopRecording = async () => {
    if (!recordingRef.current) return;
    try {
      setIsRecording(false);
      await recordingRef.current.stopAndUnloadAsync();
      const uri = recordingRef.current.getURI();
      if (uri) {
        onRecordingComplete(uri, seconds);
      }
      recordingRef.current = null;
    } catch (err) {
      console.error('Failed to stop recording', err);
    }
  };

  const formatTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}:${(0).toString().padStart(2, '0')}`;
  };

  return (
    <Modal visible={isVisible} transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <Text style={styles.timer}>{formatTime(seconds)}</Text>
          
          <View style={styles.controlsRow}>
            {/* Waveform simulée à gauche */}
            <View style={styles.waveform}>
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <View key={i} style={[styles.waveBar, { height: Math.random() * 10 + 5 }]} />
              ))}
            </View>

            <TouchableOpacity style={styles.stopButton} onPress={onClose}>
              <View style={styles.stopSquare} />
            </TouchableOpacity>

            {/* Waveform simulée à droite */}
            <View style={styles.waveform}>
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <View key={i} style={[styles.waveBar, { height: Math.random() * 10 + 5 }]} />
              ))}
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const { width } = Dimensions.get('window');

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#1C1C1E', // Noir/Gris très foncé comme sur la photo
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingVertical: 40,
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  timer: {
    color: '#FFFFFF',
    fontSize: 18,
    fontFamily: 'monospace',
    marginBottom: 30,
    letterSpacing: 1,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  stopButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#FF453A', // Rouge iOS
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 30,
  },
  stopSquare: {
    width: 24,
    height: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 4,
  },
  waveform: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  waveBar: {
    width: 2,
    backgroundColor: '#666',
    borderRadius: 1,
  }
});
