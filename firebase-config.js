// ============================================================
//  Firebase-Zugangsdaten – HIER EINTRAGEN (siehe ANLEITUNG.md, Schritt 3)
//  Diese Werte sind nicht geheim; sie dürfen öffentlich im Code stehen.
//  Geschützt werden eure Daten durch die Regeln in firestore.rules.
// ============================================================
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyC0ZPzEwSQuMtnkFhAymWcM2O3mP6eZtoM",
  authDomain: "bestandsliste-next.firebaseapp.com",
  projectId: "bestandsliste-next",
  appId: "1:317526386181:web:915f14c983bc9f3f849e6c"
};

// Nur E-Mail-Adressen mit diesen Endungen dürfen sich als Mitarbeiter anmelden.
// Muss mit der Zeile in firestore.rules übereinstimmen.
window.FIRMEN_DOMAINS = ["nextcom.de"];
