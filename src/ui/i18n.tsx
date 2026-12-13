// UI translations (German / English). The game title always stays German.

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { GridLocation, Place, Solution, Tip } from "../engine";

export type Lang = "de" | "en";
export const LANGS: Lang[] = ["de", "en"];
export const TITLE = "Finden Sie Minden?";

const S = {
  // header
  "header.menu": ["MENÜ", "MENU"],
  "header.round": ["RUNDE {n}", "ROUND {n}"],
  "header.grid": ["RASTER", "GRID"],
  "header.gridTitle": ["Raster-Overlay ein/aus (Taste G)", "Toggle grid overlay (key G)"],
  "header.states": ["BUNDESLÄNDER", "STATES"],
  "header.statesTitle": ["Grenzen der Bundesländer ein/aus", "Toggle German state borders"],
  "header.themeTitle": ["Theme wechseln", "Switch theme"],
  "header.soundOn": ["AN", "ON"],
  "header.soundOff": ["AUS", "OFF"],
  "header.soundTitle": ["Ton an/aus", "Sound on/off"],
  "header.langTitle": ["Sprache: Deutsch (zu Englisch wechseln)", "Language: English (switch to German)"],
  "header.progress": ["Spitze auf Feld {pos} von {end} (Endzone)", "Leader on field {pos} of {end} (end zone)"],

  // cards
  "card.round": ["RUNDE {n}", "ROUND {n}"],
  "card.card": ["KARTE", "CARD"],
  "card.keep": ["behalten ab {n} Steinen", "keep with {n}+ stones"],
  "card.keepCorrect": ["behalten ab {n} richtigen Steinen", "keep with {n}+ correct stones"],

  // colours, rulesets
  "color.yellow": ["Gelb", "Yellow"],
  "color.orange": ["Orange", "Orange"],
  "color.green": ["Grün", "Green"],
  "color.blue": ["Blau", "Blue"],
  "color.red": ["Rot", "Red"],
  "color.purple": ["Lila", "Purple"],
  "meaning.classic-2007.yellow": ["Städte", "Cities"],
  "meaning.classic-2007.orange": ["Orte", "Towns"],
  "meaning.classic-2007.green": ["Naturräume", "Nature"],
  "meaning.classic-2007.blue": ["Profi", "Expert"],
  "meaning.edition-2018.yellow": ["Großstädte", "Major cities"],
  "meaning.edition-2018.red": ["Städte", "Towns"],
  "meaning.edition-2018.blue": ["Gewässer & Naturräume", "Water & nature"],
  "meaning.edition-2018.purple": ["Sehenswürdigkeiten", "Sights"],
  "ruleset.classic-2007": ["Klassik (2007)", "Classic (2007)"],
  "ruleset.edition-2018": ["Neuauflage (2018)", "New edition (2018)"],
  "endzone.classic-2007": ["orangefarbene Schlussfelder", "orange final fields"],
  "endzone.edition-2018": ["dunkelblaue Felder", "dark blue fields"],

  // grid stages
  "stage.0": ["Ost/West", "East/West"],
  "stage.1": ["Zone", "Zone"],
  "stage.2": ["Planquadrat", "Square"],
  "stage.3": ["Viertel", "Quarter"],
  "side.W": ["West", "West"],
  "side.E": ["Ost", "East"],
  "zone.N": ["Nord", "North"],
  "zone.M": ["Mitte", "Middle"],
  "zone.S": ["Süd", "South"],
  "location": ["{side} · {zone} · Planquadrat {square} · Viertel {quarter}", "{side} · {zone} · square {square} · quarter {quarter}"],
  "stone.aria": ["Stein {n}, {stage}: {value}", "Stone {n}, {stage}: {value}"],
  "stone.locked": ["gesperrt", "locked"],
  "stone.empty": ["leer", "empty"],
  "stone.correct": [", richtig", ", correct"],
  "stone.wrong": [", falsch", ", wrong"],

  // track + players
  "track.aria": ["Siegpunktleiste", "Victory track"],
  "track.token": ["{name}: Feld {n}", "{name}: field {n}"],
  "players.aria": ["Spieler", "Players"],
  "players.field": ["Feld", "Field"],
  "players.trades": ["TAUSCH", "TRADES"],
  "players.chip": ["CHIP", "CHIP"],
  "players.doubt": ["ZWEIFEL", "CHALLENGE"],

  // privacy
  "privacy.label": ["SICHTSCHUTZ", "PRIVACY SCREEN"],
  "privacy.before": ["Gerät an ", "Pass the device to "],
  "privacy.after": [" weitergeben", ""],
  "privacy.default": ["Die anderen schauen bitte weg. Dein Tipp bleibt bis zur Auswertung geheim.", "Everyone else, please look away. Your tip stays secret until the reveal."],
  "privacy.progress": ["{done} von {total} haben getippt. Die anderen schauen bitte weg.", "{done} of {total} have tipped. Everyone else, please look away."],
  "privacy.go": ["ICH BIN {name} – LOS", "I AM {name} – GO"],

  // tipping
  "tip.stones": ["DEINE TIPPSTEINE · {n}/{max}", "YOUR STONES · {n}/{max}"],
  "tip.stage": ["STEIN {n}: {stage}", "STONE {n}: {stage}"],
  "tip.required": ["(PFLICHT)", "(REQUIRED)"],
  "tip.optional": ["(FREIWILLIG)", "(OPTIONAL)"],
  "tip.groupAria": ["Stufe {n}: {stage} wählen", "Stage {n}: choose {stage}"],
  "tip.placeHint": ["Enter oder Klick: Stein setzen.", "Press Enter or click to place the stone."],
  "tip.chooseHint": ["Ein Klick auf die Karte oder eine Option setzt den Stein.", "One click on the map or an option places the stone."],
  "tip.allSet": ["Alle Steine gesetzt.", "All stones placed."],
  "tip.outside": ["Dieser Punkt liegt außerhalb deiner bisherigen Auswahl.", "This point is outside your current selection."],
  "tip.full": ["Alle {n} Steine sind gesetzt.", "All {n} stones are placed."],
  "tip.undo": ["⌫ LETZTEN STEIN ZURÜCK", "⌫ TAKE BACK LAST STONE"],
  "tip.confirm": ["TIPP BESTÄTIGEN", "CONFIRM TIP"],
  "tip.stone": ["STEIN", "STONE"],
  "tip.stonesWord": ["STEINE", "STONES"],
  "keys.select": ["Auswahl", "select"],
  "keys.place": ["Stein setzen", "place stone"],
  "keys.undo": ["zurück", "undo"],
  "keys.confirm": ["bestätigen", "confirm"],
  "keys.zoom": ["Zoom", "zoom"],
  "keys.pan": ["Karte schieben", "pan map"],
  "map.zoomIn": ["Hineinzoomen", "Zoom in"],
  "map.zoomOut": ["Herauszoomen", "Zoom out"],
  "map.reset": ["Ansicht zurücksetzen", "Reset view"],
  "map.aria": ["Karte ohne Ortsnamen", "Map without place names"],

  // game phases
  "game.start": ["SPIEL STARTEN", "START GAME"],
  "final.label": ["SPIELENDE", "GAME OVER"],
  "final.noCards": ["Keine Karten mehr", "No cards left"],
  "final.soloEnd": ["Endzone erreicht!", "End zone reached!"],
  "final.multiEnd": ["Die Endzone ist erreicht", "The end zone has been reached"],
  "final.soloText": ["Jetzt werden deine behaltenen Karten gezählt.", "Now your kept cards are counted."],
  "final.multiText": ["Die Runde ist komplett ausgewertet. Jetzt folgt die Schlusswertung der behaltenen Karten.", "The round is fully scored. Now the kept cards are scored."],
  "final.button": ["SCHLUSSWERTUNG", "FINAL SCORING"],
  "board.goal": ["Ziel: Endzone (ab Feld {n})", "Goal: end zone (field {n} and up)"],
  "board.endzone": ["Endzone ab Feld {n}", "End zone from field {n}"],
  "board.lastRound": ["LETZTE RUNDE", "LAST ROUND"],
  "board.deck": ["Stapel {n}", "Deck {n}"],
  "board.discard": ["Ablage {n}", "Discard {n}"],
  "choose.head": ["RUNDE {n} · KARTEN WÄHLEN", "ROUND {n} · CHOOSE CARDS"],
  "choose.title": [" wählt eine Karte", " chooses a card"],
  "choose.order": ["Reihenfolge von hinten nach vorne: {order}. Wer vorne liegt, bekommt die letzte Karte.", "Order from back to front: {order}. The leader gets the last card."],
  "hands.label": ["GEWÄHLT", "CHOSEN"],
  "trade.head": ["RUNDE {n} · TAUSCHEN", "ROUND {n} · TRADE"],
  "trade.title": [": Karte behalten oder tauschen?", ": keep or trade your card?"],
  "trade.viaStone": ["Keine Tauschkarten mehr. Mehrfach-Tausch: Du kannst tauschen, tippst dann aber mit höchstens 3 Steinen.", "No trades left. Multi-trade: you may still trade, but then you tip with at most 3 stones."],
  "trade.text": ["Tauschen legt die Karte ab und zieht die oberste vom Stapel. Übrig: {n}.", "Trading discards the card and draws the top card of the deck. Left: {n}."],
  "trade.button": ["TAUSCHEN", "TRADE"],
  "trade.buttonStone": ["TAUSCHEN (−1 STEIN)", "TRADE (−1 STONE)"],
  "trade.keep": ["BEHALTEN", "KEEP"],
  "challenge.head": ["RUNDE {n} · ANZWEIFELN", "ROUND {n} · CHALLENGE"],
  "challenge.title": [": Einen Tipp anzweifeln?", ": challenge a tip?"],
  "challenge.text": [
    "Alle Tipps liegen jetzt offen. Ist der angezweifelte Tipp falsch, rückst du 1 Feld vor und bekommst den Chip zurück. Ist er richtig, bekommt der andere deinen Chip.",
    "All tips are now revealed. If the challenged tip is wrong, you move 1 field and get your chip back. If it is right, the other player gets your chip.",
  ],
  "challenge.player": ["Spieler", "Player"],
  "challenge.card": ["Karte", "Card"],
  "challenge.tip": ["Tipp", "Tip"],
  "challenge.by": ["angezweifelt von {name}", "challenged by {name}"],
  "challenge.button": ["ANZWEIFELN", "CHALLENGE"],
  "challenge.pass": ["PASSEN", "PASS"],

  // reveal
  "move.stay": ["{name} bleibt stehen.", "{name} stays put."],
  "move.stayYou": ["Du bleibst stehen.", "You stay put."],
  "move.advance": ["{name} rückt {n} {fields} vor ({from} → {to}{skipped}).", "{name} moves {n} {fields} ({from} → {to}{skipped})."],
  "move.advanceYou": ["Du rückst {n} {fields} vor ({from} → {to}{skipped}).", "You move {n} {fields} ({from} → {to}{skipped})."],
  "move.field": ["Feld", "field"],
  "move.fields": ["Felder", "fields"],
  "move.skipped1": [", 1 besetztes Feld übersprungen", ", 1 occupied field skipped"],
  "move.skipped": [", {n} besetzte Felder übersprungen", ", {n} occupied fields skipped"],
  "reveal.head": ["RUNDE {n} · AUSWERTUNG", "ROUND {n} · REVEAL"],
  "reveal.allTipped": ["Alle haben getippt", "Everyone has tipped"],
  "reveal.order": ["Die Auflösung läuft von hinten nach vorne.", "Tips are revealed from back to front."],
  "reveal.yourTip": ["DEIN TIPP", "YOUR TIP"],
  "reveal.tipOf": ["TIPP VON {name}", "TIP BY {name}"],
  "verdict.right": ["RICHTIG!", "CORRECT!"],
  "verdict.wrong": ["DANEBEN", "MISSED"],
  "reveal.at": ["Ort liegt bei {coord}", "Location: {coord}"],
  "reveal.ref": ["Referenzpunkt: {note}", "Reference point: {note}"],
  "reveal.multi": ["Diese Karte hat {n} gültige Lösungen.", "This card has {n} valid solutions."],
  "reveal.kept": ["Karte behalten ({color}).", "Card kept ({color})."],
  "reveal.discard": ["Karte kommt auf den Ablagestapel.", "Card goes to the discard pile."],
  "reveal.discardMin": ["Karte kommt auf den Ablagestapel (behalten erst ab {n} Steinen).", "Card goes to the discard pile (keeping needs {n}+ stones)."],
  "reveal.challenged": ["Angezweifelt von {name}: ", "Challenged by {name}: "],
  "reveal.upheld": ["zu Recht – +1 Feld und Chip zurück.", "rightly – +1 field and the chip comes back."],
  "reveal.rejected": ["zu Unrecht – der Chip wechselt den Besitzer.", "wrongly – the chip changes hands."],
  "reveal.endWarn": ["Die Endzone ist erreicht. Die Runde wird noch zu Ende ausgewertet.", "The end zone has been reached. The round is still played to the end."],
  "reveal.next": ["AUFLÖSEN: {name}", "REVEAL: {name}"],
  "reveal.final": ["ZUR SCHLUSSWERTUNG", "TO FINAL SCORING"],
  "reveal.nextRound": ["NÄCHSTE RUNDE", "NEXT ROUND"],
  "reveal.skip": ["ÜBERSPRINGEN", "SKIP"],

  // end
  "reason.chips": ["Zweifel-Chips", "Challenge chips"],
  "reason.sets": ["Sets", "Sets"],
  "end.soloLabel": ["MARATHON · ERGEBNIS", "MARATHON · RESULT"],
  "end.soloReached": ["Endzone nach {n} Runden erreicht", "End zone reached after {n} rounds"],
  "end.soloAborted": ["Nach {n} Runden abgebrochen", "Stopped after {n} rounds"],
  "end.cardPoints": ["Kartenpunkte:", "Card points:"],
  "end.rank": ["PLATZ {n} DEINER BESTENLISTE", "RANK {n} IN YOUR BEST LIST"],
  "end.recRounds": ["{n} Runden", "{n} rounds"],
  "end.recCards": ["{n} Kartenpunkte", "{n} card points"],
  "end.again": ["NOCH EINMAL", "PLAY AGAIN"],
  "end.menu": ["MENÜ", "MENU"],
  "end.label": ["SCHLUSSWERTUNG", "FINAL SCORING"],
  "end.winsTie": ["Gleichstand: {names} gewinnen!", "Tie: {names} win!"],
  "end.wins": ["{name} gewinnt!", "{name} wins!"],
  "end.running": ["Schlusswertung läuft …", "Final scoring in progress …"],
  "end.none": ["Keine Wertungspunkte vergeben.", "No points awarded."],
  "end.field": ["Feld {n}", "Field {n}"],
  "end.new": ["NEUES SPIEL", "NEW GAME"],

  // setup
  "setup.soloLabel": ["SOLO · MARATHON", "SOLO · MARATHON"],
  "setup.multiLabel": ["MEHRSPIELER · HOT-SEAT", "MULTIPLAYER · HOT SEAT"],
  "setup.soloTitle": ["Marathon gegen die Leiste", "Marathon against the track"],
  "setup.multiTitle": ["Neues Spiel", "New game"],
  "setup.soloText": [
    "Eigene Regel: Erreiche die Endzone in möglichst wenigen Runden. Behaltene Karten zählen danach als Kartenpunkte. Bestwerte werden auf diesem Gerät gespeichert.",
    "House rule: reach the end zone in as few rounds as possible. Kept cards then count as card points. Best scores are saved on this device.",
  ],
  "setup.ruleset": ["REGELSATZ", "RULESET"],
  "setup.playerRange": ["2–{max} Spieler", "2–{max} players"],
  "setup.trades": ["{n}× Tausch", "{n}× trade"],
  "setup.name": ["NAME", "NAME"],
  "setup.playersLegend": ["SPIELER (OBEN = STARTET VORNE, Z. B. DER/DIE ÄLTESTE)", "PLAYERS (TOP = STARTS IN FRONT, E.G. THE OLDEST)"],
  "setup.nameAria": ["Name Spieler {n}", "Name of player {n}"],
  "setup.colorAria": ["Farbe von {name}", "Colour of {name}"],
  "setup.up": ["nach oben", "move up"],
  "setup.down": ["nach unten", "move down"],
  "setup.remove": ["entfernen", "remove"],
  "setup.add": ["+ SPIELER", "+ PLAYER"],
  "setup.shuffle": ["⤨ STARTREIHENFOLGE ZUFÄLLIG", "⤨ RANDOM START ORDER"],
  "setup.variants": ["VARIANTEN", "VARIANTS"],
  "setup.multiTrade": ["Mehrfach-Tausch: ohne Tauschkarte gegen Abgabe eines Tippsteins tauschen", "Multi-trade: with no trades left, trade by giving up one stone"],
  "setup.challenge": ["Anzweifeln: Zweifel-Chip auf einen gegnerischen Tipp setzen", "Challenge: place a challenge chip on an opponent's tip"],
  "setup.expert": ["Karten der Farbe {color} ({meaning}) mitspielen", "Include {color} cards ({meaning})"],
  "setup.invalid": ["Bitte eindeutige, nicht leere Namen vergeben.", "Please enter unique, non-empty names."],
  "setup.back": ["← ZURÜCK", "← BACK"],
  "setup.start": ["SPIEL STARTEN", "START GAME"],
  "setup.me": ["Ich", "Me"],
  "setup.playerN": ["Spieler {n}", "Player {n}"],

  // menu
  "menu.kicker": ["EIN GEOGRAFIE-TIPPSPIEL · PRIVATER NACHBAU", "A GEOGRAPHY GUESSING GAME · PRIVATE REMAKE"],
  "menu.tagline": ["Wo liegt’s? Ost oder West, Nord, Mitte oder Süd, Planquadrat, Viertel. Jeder Stein ist eine Wette.", "Where is it? East or west, north, middle or south, square, quarter. Every stone is a bet."],
  "menu.resume": ["▶ FORTSETZEN", "▶ CONTINUE"],
  "menu.resumeSolo": ["Solo · Runde {n}", "Solo · round {n}"],
  "menu.resumeMulti": ["{names} · Runde {n}", "{names} · round {n}"],
  "menu.multi": ["MEHRSPIELER", "MULTIPLAYER"],
  "menu.multiSub": ["2–6 Spieler an einem Gerät", "2–6 players on one device"],
  "menu.solo": ["SOLO: MARATHON", "SOLO: MARATHON"],
  "menu.soloBest": ["Bestwert: {n} Runden", "Best: {n} rounds"],
  "menu.soloSub": ["gegen die Leiste", "against the track"],
  "menu.daily": ["TAGESAUSWAHL", "DAILY CHALLENGE"],
  "menu.dailyToday": ["heute: {n}/20", "today: {n}/20"],
  "menu.dailySub": ["5 Orte pro Tag", "5 places per day"],
  "menu.grid": ["RASTER-EDITOR", "GRID EDITOR"],
  "menu.gridSub": ["Raster prüfen & anpassen", "check & adjust the grid"],
  "menu.rules": ["REGELN", "RULES"],
  "menu.credits": ["{n} Orte · Kartendaten: Natural Earth (gemeinfrei) · Ortskoordinaten: Wikidata (CC0)", "{n} places · Map data: Natural Earth (public domain) · Coordinates: Wikidata (CC0)"],

  // daily
  "daily.place": ["ORT {i} / {n} · BISHER {pts} PUNKTE", "PLACE {i} / {n} · {pts} POINTS SO FAR"],
  "daily.right": ["RICHTIG! +{n}", "CORRECT! +{n}"],
  "daily.wrong": ["DANEBEN · 0", "MISSED · 0"],
  "daily.next": ["NÄCHSTER ORT", "NEXT PLACE"],
  "daily.result": ["ERGEBNIS", "RESULT"],
  "daily.title": ["Tagesauswahl {date}", "Daily challenge {date}"],
  "daily.played": ["Heute schon gespielt. Morgen gibt es neue Orte.", "Already played today. New places tomorrow."],
  "daily.practice": ["NOCHMAL ÜBEN (ZÄHLT NICHT)", "PRACTICE AGAIN (DOESN'T COUNT)"],
  "daily.label": ["TAGESAUSWAHL · EIGENE REGEL", "DAILY CHALLENGE · HOUSE RULE"],
  "daily.copy": ["ERGEBNIS KOPIEREN", "COPY RESULT"],
  "daily.copied": ["KOPIERT ✓", "COPIED ✓"],
  "daily.shareTitle": [TITLE + " · Tagesauswahl {date}", TITLE + " · Daily {date}"],
  "daily.shareTitleRegion": [TITLE + " · {region} · Tagesauswahl {date}", TITLE + " · {region} · Daily {date}"],
  "daily.sharePoints": ["{a} / {b} Punkte", "{a} / {b} points"],

  // grid editor
  "grid.title": ["RASTER-EDITOR", "GRID EDITOR"],
  "grid.help": [
    "Klick auf die Karte zeigt Koordinate und Rasterfeld. Werte vom echten Spielplan abmessen und als „cells“ eintragen (siehe docs/RULES.md).",
    "Click the map to see the coordinate and grid cell. Measure your real board and enter the squares as “cells” (see docs/RULES.md).",
  ],
  "grid.outside": [" (außerhalb, zugeordnet)", " (outside, assigned)"],
  "grid.copy": ["KOORDINATE KOPIEREN", "COPY COORDINATE"],
  "grid.showPlaces": ["alle {n} Orte anzeigen", "show all {n} places"],
  "grid.check": ["Datencheck mit diesem Raster: {e} Fehler, {b} grenznahe Orte", "Data check with this grid: {e} errors, {b} places near a border"],
  "grid.preview": ["VORSCHAU", "PREVIEW"],
  "grid.apply": ["FÜR NEUE SPIELE ÜBERNEHMEN", "USE FOR NEW GAMES"],
  "grid.saved": ["Gespeichert: gilt für neue Spiele auf diesem Gerät.", "Saved: applies to new games on this device."],
  "grid.reset": ["ZURÜCKSETZEN", "RESET"],
  "grid.resetDone": ["Zurückgesetzt auf src/config/grid.json.", "Reset to src/config/grid.json."],
  "grid.download": ["HERUNTERLADEN", "DOWNLOAD"],
  "grid.menu": ["← MENÜ", "← MENU"],
  "grid.jsonAria": ["Raster-Konfiguration (JSON)", "Grid configuration (JSON)"],

  // online
  "menu.online": ["ONLINE SPIELEN", "PLAY ONLINE"],
  "menu.map": ["KARTE", "MAP"],
  "menu.changeMap": ["WECHSELN", "CHANGE"],
  "menu.changeMapTitle": ["Andere Karte wählen (Deutschland oder Europa)", "Choose another map (Germany or Europe)"],

  // regions
  "region.germany": ["Deutschland", "Germany"],
  "region.europe": ["Europa", "Europe"],
  "region.kicker": ["WELCHE KARTE?", "WHICH MAP?"],
  "region.title": ["Wo wird gesucht?", "Where do we search?"],
  "region.germanySub": ["Das Original: von Flensburg bis Garmisch", "The original: from Flensburg to Garmisch"],
  "region.europeSub": ["Von Lissabon bis Moskau, vom Nordkap bis Kreta", "From Lisbon to Moscow, from the North Cape to Crete"],
  "region.places": ["{n} Orte", "{n} places"],
  "region.gridInfo": ["Ost/West am {m}. Längengrad · Zonen bei {n}° und {s}° N", "East/west at {m}°E · zones at {n}° and {s}°N"],
  "region.hint": ["Regeln und Spielablauf sind auf beiden Karten gleich. Wechseln geht jederzeit im Hauptmenü.", "Rules and game flow are the same on both maps. You can switch any time in the main menu."],
  "region.last": ["zuletzt gewählt", "last chosen"],
  "region.keys": ["Karte wählen", "choose a map"],
  "region.enter": ["los geht’s", "let’s go"],
  "online.map": ["Karte", "Map"],
  "menu.onlineSub": ["Freunde per Link einladen", "invite friends with a link"],
  "menu.onlineBack": ["▶ ZURÜCK IN RAUM {code}", "▶ BACK TO ROOM {code}"],
  "online.label": ["ONLINE-MEHRSPIELER", "ONLINE MULTIPLAYER"],
  "online.title": ["Mit Freunden online spielen", "Play online with friends"],
  "online.text": ["Erstelle einen Raum und schick deinen Freunden den Link. Jeder spielt auf seinem eigenen Gerät.", "Create a room and send your friends the link. Everyone plays on their own device."],
  "online.yourName": ["DEIN NAME", "YOUR NAME"],
  "online.yourColor": ["DEINE FARBE", "YOUR COLOUR"],
  "online.create": ["RAUM ERSTELLEN", "CREATE ROOM"],
  "online.joinTitle": ["Einem Raum beitreten", "Join a room"],
  "online.code": ["RAUMCODE", "ROOM CODE"],
  "online.join": ["BEITRETEN", "JOIN"],
  "online.invited": ["Du wurdest in den Raum {code} eingeladen.", "You have been invited to room {code}."],
  "online.connecting": ["Verbinde mit dem Server …", "Connecting to the server …"],
  "online.reconnecting": ["Verbindung unterbrochen – verbinde neu …", "Connection lost – reconnecting …"],
  "online.room": ["RAUM {code}", "ROOM {code}"],
  "online.invite": ["EINLADUNGSLINK", "INVITATION LINK"],
  "online.inviteHint": ["Schick diesen Link an deine Freunde. Wer ihn öffnet, landet direkt hier in der Lobby.", "Send this link to your friends. Opening it brings them straight into this lobby."],
  "online.copy": ["LINK KOPIEREN", "COPY LINK"],
  "online.copied": ["KOPIERT ✓", "COPIED ✓"],
  "online.share": ["TEILEN", "SHARE"],
  "online.players": ["SPIELER ({n}/{max})", "PLAYERS ({n}/{max})"],
  "online.host": ["HOST", "HOST"],
  "online.you": ["(du)", "(you)"],
  "online.kick": ["ENTFERNEN", "REMOVE"],
  "online.settings": ["EINSTELLUNGEN", "SETTINGS"],
  "online.onlyHost": ["Nur der Host kann die Einstellungen ändern und das Spiel starten.", "Only the host can change the settings and start the game."],
  "online.start": ["SPIEL STARTEN", "START GAME"],
  "online.needTwo": ["Mindestens 2 Spieler nötig.", "At least 2 players are needed."],
  "online.orderHint": ["Reihenfolge = Startreihenfolge (oben startet vorne).", "Order = start order (top starts in front)."],
  "online.waitingFor": ["Warte auf {name} …", "Waiting for {name} …"],
  "online.rematch": ["NEUES SPIEL (ZUR LOBBY)", "PLAY AGAIN (BACK TO LOBBY)"],
  "online.waitHostRematch": ["Der Host kann ein neues Spiel starten.", "The host can start another game."],
  "online.leave": ["RAUM VERLASSEN", "LEAVE ROOM"],
  "online.tipSent": ["Dein Tipp ist abgegeben", "Your tip is in"],
  "online.tipHead": ["RUNDE {n} · TIPPEN", "ROUND {n} · TIPPING"],
  "online.waitingForTips": ["Warte auf: {names}", "Waiting for: {names}"],
  "online.openTips": [
    "Offen tippen: nacheinander, alle sehen die Tipps der anderen auf der Karte (aus: alle tippen gleichzeitig und geheim)",
    "Open tipping: one after another, everybody sees the others' tips on the map (off: everybody tips secretly at once)",
  ],
  "online.yourTurnTip": ["Du bist dran mit Tippen", "Your turn to tip"],
  "online.tipping": [" tippt gerade …", " is tipping …"],
  "online.tipOrder": ["Reihenfolge: {order}", "Order: {order}"],
  "online.tipsSoFar": ["TIPPS DIESER RUNDE", "TIPS THIS ROUND"],
  "online.notYet": ["noch nicht dran", "not yet"],
  "online.othersOnMap": ["Die Tipps der anderen siehst du auf der Karte.", "You can see the others' tips on the map."],
  "online.tippedCount": ["{n}/{total} haben getippt", "{n}/{total} have tipped"],
  "online.offline": ["OFFLINE", "OFFLINE"],
  "online.err.room_not_found": ["Diesen Raum gibt es nicht (mehr).", "This room does not exist (any more)."],
  "online.err.room_full": ["Der Raum ist voll.", "The room is full."],
  "online.err.game_running": ["Das Spiel in diesem Raum läuft schon.", "The game in this room has already started."],
  "online.err.name_taken": ["Der Name ist in diesem Raum schon vergeben.", "This name is already taken in this room."],
  "online.err.bad_token": ["Deine Sitzung ist abgelaufen. Bitte neu beitreten.", "Your session has expired. Please join again."],
  "online.err.kicked": ["Du wurdest vom Host aus dem Raum entfernt.", "The host removed you from the room."],
  "online.err.connection": ["Keine Verbindung zum Server. Läuft der Online-Server? (siehe docs/ONLINE.md)", "Cannot reach the server. Is the online server running? (see docs/ONLINE.md)"],
  "online.err.generic": ["Fehler: {msg}", "Error: {msg}"],

  // misc
  "error.prefix": ["Aktion nicht möglich: ", "Action not possible: "],
} satisfies Record<string, [string, string]>;

export type TKey = keyof typeof S;

/** German hints -> English */
export const HINTS_EN: Record<string, string> = {
  Berg: "Mountain",
  "Berg im Schwarzwald": "Mountain in the Black Forest",
  "Berg im Siebengebirge": "Mountain in the Siebengebirge",
  Insel: "Island",
  "Insel (deutscher Teil)": "Island (German part)",
  Landschaft: "Region",
  Gebirge: "Mountains",
  Halbinsel: "Peninsula",
  Mittelgebirge: "Low mountain range",
  Kreidefelsen: "Chalk cliff",
  Waldgebiet: "Forest",
  Schlucht: "Gorge",
  See: "Lake",
  Stausee: "Reservoir",
  Meeresbucht: "Bay",
  Meeresarm: "Sea inlet",
  "Lagune (deutscher Teil)": "Lagoon (German part)",
  Flussquelle: "River source",
  Flusstal: "River valley",
  "Welche Stadt?": "Which city?",
  Vulkan: "Volcano",
  Vulkaninsel: "Volcanic island",
  Inselgruppe: "Archipelago",
  Kap: "Cape",
  Meerenge: "Strait",
  Kanal: "Canal",
  Seenkette: "Chain of lakes",
  Fjord: "Fjord",
  Flussdelta: "River delta",
  Wasserfall: "Waterfall",
  "Stadt in Frankreich": "Town in France",
  "Stadt in Spanien": "City in Spain",
  "Stadt in Norwegen": "City in Norway",
  "auf Capri": "on Capri",
  "„Draculas Schloss“": "“Dracula’s castle”",
  "Stadt in Bayern": "Town in Bavaria",
  "Stadt in Sachsen-Anhalt": "Town in Saxony-Anhalt",
  "Stadt in Niedersachsen": "City in Lower Saxony",
  "Stadt in Schleswig-Holstein": "Town in Schleswig-Holstein",
};

export function translate(lang: Lang, key: TKey, vars?: Record<string, string | number>): string {
  const entry = S[key];
  let s: string = entry ? entry[lang === "en" ? 1 : 0] : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

export function formatCoordL(lang: Lang, lat: number, lon: number, digits = 2): string {
  const f = (v: number) => {
    const s = Math.abs(v).toFixed(digits);
    return lang === "de" ? s.replace(".", ",") : s;
  };
  return `${f(lat)}°${lat >= 0 ? "N" : "S"}, ${f(lon)}°${lon >= 0 ? "E" : "W"}`;
}

export interface I18n {
  lang: Lang;
  t: (key: TKey, vars?: Record<string, string | number>) => string;
  placeName: (p: Place) => string;
  placeHint: (p: Place) => string | undefined;
  solutionNote: (s: Solution) => string | undefined;
  coord: (lat: number, lon: number, digits?: number) => string;
  location: (loc: GridLocation) => string;
  tip: (tip: Tip) => string;
  stageValue: (tip: Partial<Tip>, i: number) => string | null;
  zoneLabels: Record<"N" | "M" | "S", string>;
  colorLabel: (key: string) => string;
  colorMeaning: (ruleset: string, key: string) => string;
  rulesetLabel: (id: string) => string;
  regionLabel: (id: string) => string;
}

export function makeI18n(lang: Lang): I18n {
  const t = (key: TKey, vars?: Record<string, string | number>) => translate(lang, key, vars);
  const side = (s: string) => t(`side.${s}` as TKey);
  const zone = (z: string) => t(`zone.${z}` as TKey);
  return {
    lang,
    t,
    placeName: (p) => (lang === "en" && p.name_en) || p.name,
    placeHint: (p) => (p.hint ? (lang === "en" ? p.hint_en ?? HINTS_EN[p.hint] ?? p.hint : p.hint) : undefined),
    solutionNote: (s) => (lang === "en" ? s.note_en ?? s.note : s.note),
    coord: (lat, lon, digits) => formatCoordL(lang, lat, lon, digits),
    location: (loc) => t("location", { side: side(loc.side), zone: zone(loc.zone), square: loc.squareLabel, quarter: loc.quarter }),
    tip: (tp) => {
      const parts = [side(tp.side)];
      if (tp.zone) parts.push(zone(tp.zone));
      if (tp.square !== undefined) parts.push(`${tp.zone}${tp.square}`);
      if (tp.quarter) parts.push(tp.quarter);
      return parts.join(" · ");
    },
    stageValue: (tp, i) => {
      if (i === 0) return tp.side ? side(tp.side) : null;
      if (i === 1) return tp.zone ? zone(tp.zone) : null;
      if (i === 2) return tp.square !== undefined ? `${tp.zone}${tp.square}` : null;
      return tp.quarter ?? null;
    },
    zoneLabels: { N: zone("N").toUpperCase(), M: zone("M").toUpperCase(), S: zone("S").toUpperCase() },
    colorLabel: (key) => t(`color.${key}` as TKey),
    colorMeaning: (rs, key) => t(`meaning.${rs}.${key}` as TKey),
    rulesetLabel: (id) => t(`ruleset.${id}` as TKey),
    regionLabel: (id) => t(`region.${id}` as TKey),
  };
}

const I18nContext = createContext<I18n>(makeI18n("de"));

export function I18nProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  const value = useMemo(() => makeI18n(lang), [lang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);

/** for tests: every key has both languages */
export const ALL_KEYS = Object.keys(S) as TKey[];
