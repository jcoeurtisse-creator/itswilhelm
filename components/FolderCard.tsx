import React from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Dimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';

const { width } = Dimensions.get('window');

interface FolderCardProps {
  title: string;
  count?: number;
  onPress?: () => void;
}

export default function FolderCard({ title, count = 0, onPress }: FolderCardProps) {
  return (
    <TouchableOpacity style={styles.cardContainer} activeOpacity={0.7} onPress={onPress}>
      {/* Forme du dossier en SVG de fond */}
      <Svg 
        style={StyleSheet.absoluteFillObject} 
        viewBox="0 0 160 125" 
        preserveAspectRatio="none"
      >
        <Path
          d="M 14,14 
             C 14,6 20,0 28,0 
             L 65,0 
             C 73,0 77,5 81,10 
             L 89,20 
             C 92,24 97,26 103,26 
             L 146,26 
             C 154,26 160,32 160,40 
             L 160,111 
             C 160,119 154,125 146,125 
             L 14,125 
             C 6,125 0,119 0,111 
             L 0,28 
             C 0,20 6,14 14,14 Z"
          fill="#1C1C1E"
        />
      </Svg>

      {/* Contenu textuel superposé */}
      <View style={styles.contentContainer}>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        <Text style={styles.count}>
          {count} note{count > 1 ? 's' : ''}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  cardContainer: {
    width: (width - 32 - 12) / 2, // S'aligne parfaitement sur ta grille HomeScreen
    height: 135,
    marginBottom: 14,
    position: 'relative',
  },
  contentContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingBottom: 16,
    justifyContent: 'flex-end', // Aligne le texte en bas du dossier
  },
  title: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    marginBottom: 4,
  },
  count: {
    color: '#8E8E93',
    fontSize: 13,
    fontWeight: '400',
  },
});
