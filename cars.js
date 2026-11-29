/* Fahrzeuge: alles Fahrzeugspezifische steckt hier (Cockpit-Grafik, Drehzahlmesser, Getriebe, Klang).
   skin: Ordner mit den Teilstücken der Cockpit-Grafik (bg, name, card, tach, boost, start, switch, getriebe, auspuff, gas, brake).
   gauge/boost: Zeigergeometrie in Bildpixeln der Grafik (1670×942), passend zum aufgedruckten Zifferblatt. */
const CARS=[{
  id:'monster-v8',name:'Monster V8',tag:'Monster Truck · Big-Block V8 · 7,4 l · Turbo',
  skin:'img/monster-v8/',
  theme:{accent:'#f5b21f',red:'#e0262b'},
  gauge:{maxRpm:6000,redline:4600,startDeg:-126,sweep:252,cx:840,cy:367,len:214,hub:31},
  boost:{max:2.4,startDeg:-119,sweep:238,cx:1326,cy:436,len:100,hub:21},
  engine:{idle:800,revLimit:5700,stall:2400,up:6800,down:4600,boost:1.9},
  drive:{gears:[4.0,2.6,1.8,1.3,1.0],final:5.2,circ:5.0,accel:[5.5,4.0,2.9,2.1,1.6]},
  shift:{upLow:1900,upHigh:5200,downLow:1000,downHigh:2800,time:.24},
  // Klang: Druckstoß-Breite thump [Leerlauf, Höchstdrehzahl] in ms, Rohrlängen pipe in ms je Bank (≈ 1/(2·ms) Hz Grundresonanz),
  // muffler [Grund-, Zusatz-Grenzfrequenz] in Hz, cylVar = Streuung je Zylinder (mehr = unruhiger, blubbernder)
  sound:{banks:[[0,270,450,540],[90,180,360,630]],res:[[52,170],[60,198]],lope:.75,grit:.22,whine:{mult:.22,gain:.025},drive:1.5,
         pipe:[7.4,8.4],pipeFb:.62,thump:[3.2,1.0],cylVar:.22,muffler:[140,1400],crackle:1,bang:1,shiftPop:.6}
}];
