// Novità dell'app: la più recente in alto. Ogni volta che cambia qualcosa, aggiungere una voce qui
// (id nuovo = data): all'apertura le ragazze vedono l'avviso una volta sola.
const NOVITA = [
  {
    id: "2026-12-05",
    titolo: "5 dicembre 2026 – DA LEGGERE TUTTE",
    // "fino": l'avviso si riapre a ogni apertura dell'app fino a questo giorno compreso, poi solo una volta come le altre
    fino: "2026-12-09",
    avviso: "Ragazze, questa novità dovete leggerla tutte, anche chi non usa l'app tutti i giorni. Questo avviso si riapre ogni volta che aprite l'app fino a mercoledì 9 dicembre.",
    punti: [
      "Tasto Invio: mentre scrivete un ordine, Invio vi porta al campo successivo (per esempio da Nome a Cognome). Non salva e non chiude più l'ordine, quindi non dovete rifare niente. Nelle note, Invio va a capo.",
      "Per salvare l'ordine toccate sempre il pulsante \"Salva\" in fondo al modulo.",
      "Il modulo non si chiude più se toccate per sbaglio la parte scura fuori dall'ordine.",
      "Se toccate \"Chiudi\" con un ordine già scritto, l'app vi chiede di toccare una seconda volta: così non lo perdete per sbaglio.",
      "Se l'ordine si chiude lo stesso (per esempio si spegne il telefono o si chiude l'app), toccate \"Nuovo ordine\": in alto trovate il tasto \"Riprendi\" con tutto quello che avevate scritto. Controllate e toccate \"Salva\". Se invece volete partire da zero, toccate \"Ricomincia da capo\".",
      "Il cognome del cliente è di nuovo obbligatorio: per salvare servono nome, cognome e telefono.",
    ],
  },
  {
    id: "2026-11-21",
    titolo: "21 novembre 2026",
    punti: [
      "Il cognome del cliente per ora è facoltativo: bastano nome e telefono.",
    ],
  },
  {
    id: "2026-11-18",
    titolo: "18 novembre 2026",
    punti: [
      "Modalità prova: nel modulo ordine scegliete come operatore \"Prova\" per esercitarvi. Il cliente è già pronto, l'ordine NON va nel database e sparisce quando chiudete l'app. Il messaggio WhatsApp invece parte davvero, al numero di prova.",
      "Privacy: in fondo al messaggio di conferma per il cliente (WhatsApp o email) c'è ora il link all'informativa privacy. Non dovete fare niente: si aggiunge da solo.",
    ],
  },
  {
    id: "2026-11-17",
    titolo: "17 novembre 2026",
    punti: [
      "Nuovo: questo avviso delle novità. Lo ritrovate sempre toccando il tasto ? in alto.",
      "Privacy: se un cliente non fa ordini per 5 anni, l'app cancella da sola nome e telefono. Gli ordini restano nello storico.",
    ],
  },
  {
    id: "2026-11-14",
    titolo: "14 novembre 2026",
    punti: [
      "Nuovi colori marroni e nuova icona.",
      "Stampa: c'è il pulsante \"Scarica Excel\" con gli ordini del giorno e il totale dei prodotti.",
      "Biscotti: il preavviso conta i giorni lavorativi (lunedì e festivi non contano). Se è troppo vicino serve il PIN dei titolari.",
      "Nome, cognome e telefono del cliente sono obbligatori.",
      "Guida con le foto di tutti i tasti: tasto ? in alto.",
    ],
  },
];
