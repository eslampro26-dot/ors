import { descriptionBlocks } from './src/lib/descriptionBlocks.js';

const fr = `Classe standard, description du programme

Profitez d'une journée inoubliable à la découverte d'El Gouna et de la mer Rouge !

Horaires : 09h00 – 16h00.

Ce qui est inclus

Transferts aller-retour à l'hôtel.- Visite du lagon d'El Gouna.- Croisière en yacht et observation des dauphins.- Deux arrêts de plongée en apnée.- Équipement de plongée en apnée et de plongée.- Déjeuner buffet.- Collations, jus et boissons chaudes. Ce qui n'est pas inclus

Thé, café et autres boissons.`;

const de = `Standardklasse, Programmbeschreibung

Zeitplan: 09:00 – 16:00 Uhr.

Was ist im Lieferumfang enthalten?

Hin- und Rücktransfer vom Hotel.- Tour durch die Lagune von El Gouna.- Yachtkreuzfahrt und Delfinbeobachtung.- Zwei Schnorchelstopps.- Schnorchel- und Tauchausrüstung.- Mittagsbuffet.- Snacks, Säfte und heiße Getränke. Was ist nicht enthalten`;

for (const [label, text] of [['fr', fr], ['de', de]]) {
  console.log('=====', label);
  for (const block of descriptionBlocks(text, { prose: true })) {
    if (block.heading) console.log('H3 :', block.heading);
    for (const p of block.paragraphs || []) console.log('P  :', p);
    for (const li of block.list || []) console.log('LI :', li);
  }
}
