import { Slot } from 'expo-router';
import React from 'react';

export default function TabLayout() {
  // Remplacement de <Tabs> par <Slot> pour supprimer la bottom bar
  // Le contenu de l'historique est désormais accessible via le bouton en haut à gauche
  return <Slot />;
}
