import React from 'react';
import { StyleSheet, View, Text, ScrollView, Modal, TouchableOpacity, Dimensions, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PlayRecording } from './PlayRecording';

interface TranscriptionBottomSheetProps {
  isVisible: boolean;
  onClose: () => void;
  audioUrl: string;
  transcriptionSrt: string;
}

export function TranscriptionBottomSheet({ isVisible, onClose, audioUrl, transcriptionSrt }: TranscriptionBottomSheetProps) {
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
          
          <View style={styles.header}>
            <Text style={styles.title}>Transcription Horodatée</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close-circle" size={28} color="#999" />
            </TouchableOpacity>
          </View>

          <View style={styles.audioPlayerContainer}>
            <PlayRecording recordingURI={audioUrl} />
          </View>

          <ScrollView style={styles.transcriptionScroll} showsVerticalScrollIndicator={false}>
            <View style={styles.transcriptionContent}>
              {transcriptionSrt.includes('-->') ? (
                // Si c'est du SRT (horodaté)
                transcriptionSrt.split('\n\n').map((block, index) => {
                  const lines = block.trim().split('\n');
                  if (lines.length < 2) return null;
                  
                  // En SRT, la 2ème ligne est souvent l'horodatage
                  const timestamp = lines[1]?.includes('-->') ? lines[1] : lines[0];
                  const text = lines.slice(lines[1]?.includes('-->') ? 2 : 1).join(' ');
                  
                  return (
                    <View key={index} style={styles.transcriptionBlock}>
                      <Text style={styles.timestamp}>{timestamp}</Text>
                      <Text style={styles.transcriptionText}>{text}</Text>
                    </View>
                  );
                })
              ) : (
                // Si c'est du texte simple (anciens enregistrements)
                <Text style={styles.transcriptionText}>{transcriptionSrt}</Text>
              )}
            </View>
          </ScrollView>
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
    backgroundColor: '#fff',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    height: height * 0.75,
    paddingHorizontal: 20,
    paddingBottom: 40,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 20,
  },
  indicator: {
    width: 40,
    height: 5,
    backgroundColor: '#E0E0E0',
    borderRadius: 3,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1C1C1E',
    letterSpacing: -0.4,
  },
  closeButton: {
    padding: 4,
  },
  audioPlayerContainer: {
    backgroundColor: '#F2F2F7',
    borderRadius: 16,
    padding: 12,
    marginBottom: 24,
  },
  transcriptionScroll: {
    flex: 1,
  },
  transcriptionContent: {
    paddingBottom: 40,
  },
  transcriptionBlock: {
    marginBottom: 20,
    paddingLeft: 0, // Retrait de la bordure bleue pour plus de minimalisme
  },
  timestamp: {
    fontSize: 11,
    color: '#8E8E93',
    fontWeight: '500',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  transcriptionText: {
    fontSize: 15,
    color: '#2C2C2E',
    lineHeight: 22,
    fontWeight: '400',
  },
});
