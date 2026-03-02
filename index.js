require('dotenv').config({ path: './config.env' });
const express = require('express');
const cors = require('cors');
const fs = require('fs-extra');
const path = require('path');
const { default: makeWASocket, useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason } = require('@whiskeysockets/baileys');

const app = express();
app.use(cors());
app.use(express.json());

const SESSION_NAME = process.env.SESSION_NAME || 'auth';
let sock;
let connectionStatus = 'disconnected';
let currentNumber = null;

// ====== Initialize WhatsApp Socket ======
async function initSocket() {
  const { state, saveCreds } = await useMultiFileAuthState(SESSION_NAME);
  const { version } = await fetchLatestBaileysVersion();

  sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: false
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect } = update;

    if (connection === 'open') {
      connectionStatus = 'connected';
      currentNumber = sock.user?.id || null;
      console.log('Connected ✅');
    }

    if (connection === 'close') {
      connectionStatus = 'disconnected';
      const shouldReconnect =
        lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      if (shouldReconnect) initSocket();
    }
  });
}

initSocket();

// ====== API Endpoints ======
app.post('/api/pair', async (req, res) => {
  try {
    const { phone } = req.body;
    if (!phone) return res.status(400).json({ error: 'Phone number required' });
    if (!sock) return res.status(500).json({ error: 'Socket not ready' });

    const code = await sock.requestPairingCode(phone);
    res.json({ pairingCode: code });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to generate pairing code' });
  }
});

app.get('/api/status', (req, res) => {
  res.json({ status: connectionStatus, number: currentNumber });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));