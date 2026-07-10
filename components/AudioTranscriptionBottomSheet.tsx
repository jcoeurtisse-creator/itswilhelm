import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, View, Text, ScrollView, Modal, TouchableOpacity, Dimensions, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import { Undo, Redo } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';

interface AudioTranscriptionBottomSheetProps {
  isVisible: boolean;
  onClose: () => void;
  audioUrl: string;
  transcription: string;
  onDelete: () => void;
}

export function AudioTranscriptionBottomSheet({ isVisible, onClose, audioUrl, transcription, onDelete }: AudioTranscriptionBottomSheetProps) {
  const soundRef = useRef<Audio.Sound | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState<number>(0);
  const [position, setPosition] = useState<number>(0);
  const [showOptions, setShowOptions] = useState(false);

  useEffect(() => {
    if (isVisible && audioUrl) {
      loadSound();
    }
    return () => {
      unloadSound();
    };
  }, [isVisible, audioUrl]);

  const loadSound = async () => {
    try {
      if (soundRef.current) {
        await soundRef.current.unloadAsync();
      }
      const { sound } = await Audio.Sound.createAsync(
        { uri: audioUrl },
        { shouldPlay: false },
        onPlaybackStatusUpdate
      );
      soundRef.current = sound;
    } catch (error) {
      console.error('Error loading sound:', error);
    }
  };

  const unloadSound = async () => {
    if (soundRef.current) {
      try {
        await soundRef.current.unloadAsync();
      } catch (error) {
        console.error('Error unloading sound:', error);
      }
      soundRef.current = null;
    }
    setIsPlaying(false);
    setPosition(0);
    setDuration(0);
  };

  const onPlaybackStatusUpdate = (status: any) => {
    if (status.isLoaded) {
      setIsPlaying(status.isPlaying);
      setDuration(status.durationMillis || 0);
      setPosition(status.positionMillis || 0);
      
      if (status.didJustFinish) {
        setIsPlaying(false);
        setPosition(0);
        soundRef.current?.setPositionAsync(0);
      }
    }
  };

  const togglePlay = async () => {
    if (!soundRef.current) return;
    try {
      if (isPlaying) {
        await soundRef.current.pauseAsync();
      } else {
        await soundRef.current.playAsync();
      }
    } catch (error) {
      console.error('Error toggling play:', error);
    }
  };

  const skipBackward = async () => {
    if (!soundRef.current) return;
    try {
      const newPos = Math.max(0, position - 5000); // 5 seconds
      await soundRef.current.setPositionAsync(newPos);
      setPosition(newPos);
    } catch (error) {
      console.error('Error rewinding:', error);
    }
  };

  const skipForward = async () => {
    if (!soundRef.current) return;
    try {
      const newPos = Math.min(duration, position + 5000); // 5 seconds
      await soundRef.current.setPositionAsync(newPos);
      setPosition(newPos);
    } catch (error) {
      console.error('Error fast-forwarding:', error);
    }
  };

  const handleCopy = async () => {
    await Clipboard.setStringAsync(transcription);
    alert('Transcription copiée !');
    setShowOptions(false);
  };

  const handleDelete = () => {
    onDelete();
    onClose();
    setShowOptions(false);
  };

  const formatTime = (millis: number) => {
    const minutes = Math.floor(millis / 60000);
    const seconds = Math.floor((millis % 60000) / 1000);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const progressPercent = duration > 0 ? (position / duration) * 100 : 0;

  return (
    <Modal
      visible={isVisible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.dismissArea} onPress={onClose} activeOpacity={1} />
        
        <View style={styles.sheet}>
          <View style={styles.indicator} />
          
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={onClose} style={styles.headerButton}>
              <Ionicons name="close" size={24} color="#8E8E93" />
            </TouchableOpacity>
            
            <Text style={styles.title}>Transcription</Text>
            
            <TouchableOpacity onPress={() => setShowOptions(!showOptions)} style={styles.headerButton}>
              <Ionicons name="ellipsis-horizontal" size={24} color="#8E8E93" />
            </TouchableOpacity>
          </View>

          {showOptions && (
            <View style={styles.optionsMenu}>
              <TouchableOpacity onPress={handleCopy} style={styles.optionItem}>
                <Ionicons name="copy-outline" size={18} color="#FFFFFF" />
                <Text style={styles.optionText}>Copier</Text>
              </TouchableOpacity>
              
              <View style={styles.menuSeparator} />
              
              <TouchableOpacity onPress={handleDelete} style={styles.optionItem}>
                <Ionicons name="trash-outline" size={18} color="#FF453A" />
                <Text style={[styles.optionText, { color: '#FF453A' }]}>Supprimer</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Dynamic Scroll Content */}
          <ScrollView 
            style={styles.transcriptionScroll} 
            contentContainerStyle={styles.transcriptionContent}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.transcriptionText}>{transcription}</Text>
          </ScrollView>

          {/* Audio Progress Area */}
          <View style={styles.audioPlayerContainer}>
            <View style={styles.sliderRow}>
              <Text style={styles.timeText}>{formatTime(position)}</Text>
              
              <View style={styles.progressBarBg}>
                <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
                <View style={[styles.progressThumb, { left: `${Math.min(95, progressPercent)}%` }]} />
              </View>
              
              <Text style={styles.timeText}>{formatTime(duration)}</Text>
            </View>

            {/* Playback Controls */}
            <View style={styles.controlsRow}>
              <TouchableOpacity onPress={skipBackward} style={styles.controlButton}>
                <Undo size={22} color="#FFFFFF" strokeWidth={1.5} />
              </TouchableOpacity>

              <TouchableOpacity onPress={togglePlay} style={styles.playButton}>
                <Ionicons 
                  name={isPlaying ? "pause" : "play"} 
                  size={28} 
                  color="#FFFFFF" 
                  style={!isPlaying ? { marginLeft: 3 } : null}
                />
              </TouchableOpacity>

              <TouchableOpacity onPress={skipForward} style={styles.controlButton}>
                <Redo size={22} color="#FFFFFF" strokeWidth={1.5} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const { height } = Dimensions.get('window');

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    backgroundColor: '#151517', // Dark color like in the photo
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: height * 0.8, // Dynamic height capped at 80%
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 20,
  },
  indicator: {
    width: 36,
    height: 5,
    backgroundColor: '#3E3E42',
    borderRadius: 2.5,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  headerButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#242426',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  transcriptionScroll: {
    maxHeight: 250, // Limits height of text to keep sheet compact for small text
    marginBottom: 24,
  },
  transcriptionContent: {
    paddingVertical: 8,
  },
  transcriptionText: {
    fontSize: 16,
    color: '#FFFFFF',
    lineHeight: 24,
    fontWeight: '400',
    textAlign: 'left',
  },
  audioPlayerContainer: {
    width: '100%',
    paddingBottom: 8,
  },
  sliderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 24,
    gap: 12,
  },
  timeText: {
    color: '#8E8E93',
    fontSize: 14,
    fontWeight: '500',
    minWidth: 32,
    textAlign: 'center',
  },
  progressBarBg: {
    flex: 1,
    height: 4,
    backgroundColor: '#2C2C2E',
    borderRadius: 2,
    position: 'relative',
    justifyContent: 'center',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#0A84FF', // iOS Blue
    borderRadius: 2,
  },
  progressThumb: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#0A84FF',
    position: 'absolute',
    transform: [{ translateX: -7 }],
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 40,
    width: '100%',
  },
  controlButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#242426',
    justifyContent: 'center',
    alignItems: 'center',
  },
  playButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#0A84FF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#0A84FF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  optionsMenu: {
    position: 'absolute',
    top: 64,
    right: 20,
    backgroundColor: '#2C2C2E',
    borderRadius: 12,
    padding: 4,
    width: 140,
    zIndex: 1000,
    borderWidth: 1,
    borderColor: '#3A3A3C',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 8,
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 10,
  },
  optionText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
  },
  menuSeparator: {
    height: 1,
    backgroundColor: '#3A3A3C',
    marginHorizontal: 4,
  },
});
