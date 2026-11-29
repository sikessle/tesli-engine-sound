/* Fahrzeuge: alles Fahrzeugspezifische steckt hier (Farben, Drehzahlmesser, Getriebe, Klang). */
const CARS=[{
  id:'monster-v8',name:'Monster V8',tag:'Monster Truck · Big-Block V8 mit Kompressor',
  theme:{bg:'#1a1a1a',panel:'#262626',ink:'#ececec',muted:'#9a9a9a',accent:'#f5a524',support:'#7ac142',red:'#e0262b',onaccent:'#1a1205',
         face:'#ebe6d6',faceInk:'#161616',display:'"Saira Condensed","Barlow Semi Condensed",sans-serif'},
  gauge:{maxRpm:8000,redline:6500,startDeg:-135,sweep:270,minor:250,major:1000,label:'U/min',badge:['MONSTER','V8'],needle:'#e0262b'},
  engine:{idle:850,revLimit:6800,stall:2800,up:7500,down:5000},
  drive:{gears:[4.0,2.6,1.8,1.3,1.0],final:5.2,circ:5.0,accel:[5.5,4.0,2.9,2.1,1.6]},
  shift:{upLow:2200,upHigh:6300,downLow:1100,downHigh:3200,time:.24},
  sound:{banks:[[0,270,450,540],[90,180,360,630]],res:[[62,205],[71,236]],lope:.6,grit:.5,whine:{mult:.22,gain:.05},drive:1.6,crackle:1,bang:1,shiftPop:.6},
  art:t=>`<svg viewBox="0 0 160 96" aria-hidden="true">
    <rect x="22" y="44" width="116" height="8" rx="3" fill="#6b6f75"/>
    <path d="M40 52 L54 42 M120 52 L106 42" stroke="${t.support}" stroke-width="4" stroke-linecap="round"/>
    <path d="M18 44 L30 26 H62 L72 12 H104 L114 26 H140 L146 44 Z" fill="${t.accent}"/>
    <path d="M76 17 H101 L108 26 H71 Z" fill="#20252b"/>
    <path d="M18 44 H146" stroke="${t.onaccent}" stroke-width="3" opacity=".35"/>
    <g fill="#151210" stroke="#4a3f35" stroke-width="7" stroke-dasharray="6 5"><circle cx="40" cy="68" r="21"/><circle cx="120" cy="68" r="21"/></g>
    <circle cx="40" cy="68" r="8" fill="${t.support}"/><circle cx="120" cy="68" r="8" fill="${t.support}"/></svg>`
}];
