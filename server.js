// ============================================================
// PROXY FIREBASE - Arduino SIM800L → Firebase HTTPS
// ============================================================

const express = require('express');
const https   = require('https');
const http    = require('http');
const app     = express();

// ============================================================
// CONFIGURATION FIREBASE
// ============================================================
const FIREBASE_HOST   = 'systeme-alarme-c93dd-default-rtdb.firebaseio.com';
const FIREBASE_SECRET = ''; // Laisser vide si règles = lecture/écriture libre
                             // Sinon mettre ton secret Firebase

// ============================================================
// MIDDLEWARE
// ============================================================
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Log de chaque requête reçue
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// ============================================================
// ROUTE PING : Tester que le proxy fonctionne
// ============================================================
app.get('/ping', (req, res) => {
  console.log('[PING] Proxy opérationnel');
  res.status(200).send('OK');
});

// ============================================================
// ROUTE PRINCIPALE : Recevoir POST Arduino → Firebase
// ============================================================
// URL : http://ton-proxy.onrender.com/firebase
// Body JSON :
// {
//   "id"     : "arduino_001",
//   "lat"    : 6.437415,
//   "lng"    : 2.340551,
//   "name"   : "INTRUSION",
//   "status" : "active",
//   "type"   : "alerte"
// }
// ============================================================
app.post('/firebase', (req, res) => {

  // Vérifier que le body est bien reçu
  if (!req.body || Object.keys(req.body).length === 0) {
    console.log('[ERREUR] Body vide ou invalide');
    return res.status(400).json({ error: 'Body vide ou invalide' });
  }

  const data     = req.body;
  const deviceId = data.id || 'arduino_001';

  console.log(`[REÇU] Device: ${deviceId}`);
  console.log(`[DATA] ${JSON.stringify(data)}`);

  // Construire le JSON à envoyer à Firebase
  const jsonBody = JSON.stringify(data);

  // Construire le chemin Firebase
  // → POST sur /{deviceId}.json crée une entrée unique avec clé aléatoire
  let path = `/${deviceId}.json`;

  // Ajouter le secret si configuré
  if (FIREBASE_SECRET !== '') {
    path += `?auth=${FIREBASE_SECRET}`;
  }

  console.log(`[FIREBASE] POST https://${FIREBASE_HOST}${path}`);
  console.log(`[JSON] ${jsonBody}`);

  // Options de la requête HTTPS vers Firebase
  const options = {
    hostname : FIREBASE_HOST,
    port     : 443,
    path     : path,
    method   : 'POST',
    headers  : {
      'Content-Type'   : 'application/json',
      'Content-Length' : Buffer.byteLength(jsonBody)
    }
  };

  // Envoyer la requête HTTPS vers Firebase
  const firebaseReq = https.request(options, (firebaseRes) =>
  {
    let responseData = '';

    firebaseRes.on('data', (chunk) => {
      responseData += chunk;
    });

    firebaseRes.on('end', () => {
      console.log(`[FIREBASE] Code: ${firebaseRes.statusCode}`);
      console.log(`[FIREBASE] Réponse: ${responseData}`);

      // Renvoyer la réponse Firebase à l'Arduino
      res.status(firebaseRes.statusCode).send(responseData);
    });
  });

  // Gérer les erreurs de connexion Firebase
  firebaseReq.on('error', (err) => {
    console.error(`[FIREBASE ERREUR] ${err.message}`);
    res.status(500).json({ error: err.message });
  });

  // Timeout Firebase
  firebaseReq.setTimeout(15000, () => {
    console.error('[FIREBASE] Timeout');
    firebaseReq.destroy();
    res.status(504).json({ error: 'Firebase timeout' });
  });

  // Envoyer le body
  firebaseReq.write(jsonBody);
  firebaseReq.end();
});

// ============================================================
// ROUTE GET FIREBASE : Lire les données (optionnel)
// ============================================================
app.get('/firebase/:deviceId', (req, res) => {

  const deviceId = req.params.deviceId || 'arduino_001';
  let path = `/${deviceId}.json`;

  if (FIREBASE_SECRET !== '') {
    path += `?auth=${FIREBASE_SECRET}`;
  }

  console.log(`[FIREBASE] GET https://${FIREBASE_HOST}${path}`);

  const options = {
    hostname : FIREBASE_HOST,
    port     : 443,
    path     : path,
    method   : 'GET'
  };

  const firebaseReq = https.request(options, (firebaseRes) => {
    let responseData = '';
    firebaseRes.on('data',  (chunk) => { responseData += chunk; });
    firebaseRes.on('end', () => {
      res.status(firebaseRes.statusCode).send(responseData);
    });
  });

  firebaseReq.on('error', (err) => {
    res.status(500).json({ error: err.message });
  });

  firebaseReq.end();
});

// ============================================================
// DÉMARRAGE DU SERVEUR
// ============================================================
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log('');
  console.log('╔══════════════════════════════════════╗');
  console.log('║   PROXY FIREBASE DÉMARRÉ              ║');
  console.log(`║   Port : ${PORT}                        ║`);
  console.log('║   Routes :                            ║');
  console.log('║   GET  /ping                          ║');
  console.log('║   POST /firebase                      ║');
  console.log('║   GET  /firebase/:deviceId            ║');
  console.log('╚══════════════════════════════════════╝');
  console.log('');
});