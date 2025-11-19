// backend.js
const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();

app.use(express.json()); // Express 4.16+ intègre body-parser

const dbPath =
    process.env.NODE_ENV === "production"
        ? "/app/data.sqlite" // Railway ou autre prod
        : path.join(__dirname, "data.sqlite"); // Local

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error("Erreur d'ouverture de la base:", err.message);
    }
});

// Création table compteur + historique (sécurisé)
db.serialize(() => {
    db.run(
        'CREATE TABLE IF NOT EXISTS counter (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, value INTEGER)'
    );
    db.get('SELECT COUNT(*) AS count FROM counter', (err, row) => {
        if (!err && row.count === 0) {
            db.run(
                'INSERT INTO counter (name, value) VALUES (?, ?)',
                ['Default', 0]
            );
        }
    });
    db.run(`
        CREATE TABLE IF NOT EXISTS history (
                                               id INTEGER PRIMARY KEY AUTOINCREMENT,
                                               action TEXT,
                                               value INTEGER,
                                               timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);
});

// Récupérer la valeur du compteur (id 1)
app.get('/counter', (req, res) => {
    db.get('SELECT value FROM counter WHERE id=1', (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.status(404).json({ error: "Compteur non trouvé" });
        res.json({ value: row.value });
    });
});

// Récupérer l'historique (10 derniers)
app.get('/history', (req, res) => {
    db.all(
        'SELECT action, value, timestamp FROM history ORDER BY id DESC LIMIT 10',
        (err, rows) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ history: rows });
        }
    );
});

// Incrémenter
app.post('/counter/increment', (req, res) => {
    db.run('UPDATE counter SET value = value + 1 WHERE id=1', function (err) {
        if (err) return res.status(500).json({ error: err.message });
        db.get('SELECT value FROM counter WHERE id=1', (err, row) => {
            if (err) return res.status(500).json({ error: err.message });
            db.run(
                'INSERT INTO history (action, value) VALUES (?, ?)',
                ['increment', row.value]
            );
            res.json({ value: row.value });
        });
    });
});

// Décrémenter
app.post('/counter/decrement', (req, res) => {
    db.run('UPDATE counter SET value = value - 1 WHERE id=1', function (err) {
        if (err) return res.status(500).json({ error: err.message });
        db.get('SELECT value FROM counter WHERE id=1', (err, row) => {
            if (err) return res.status(500).json({ error: err.message });
            db.run(
                'INSERT INTO history (action, value) VALUES (?, ?)',
                ['decrement', row.value]
            );
            res.json({ value: row.value });
        });
    });
});

// Modifier la valeur directement
app.put('/counter', (req, res) => {
    const val = Number(req.body.value);
    if (!Number.isInteger(val)) {
        return res.status(400).json({ error: "La valeur doit être un nombre entier." });
    }
    db.run('UPDATE counter SET value = ? WHERE id=1', val, function (err) {
        if (err) return res.status(500).json({ error: err.message });
        db.get('SELECT value FROM counter WHERE id=1', (err, row) => {
            if (err) return res.status(500).json({ error: err.message });
            db.run(
                'INSERT INTO history (action, value) VALUES (?, ?)',
                ['set', row.value]
            );
            res.json({ value: row.value });
        });
    });
});

// Réinitialiser compteur et historique
app.post('/reset', (req, res) => {
    db.serialize(() => {
        db.run('UPDATE counter SET value = 0 WHERE id=1');
        db.run('DELETE FROM history');
    });
    res.json({ success: true });
});

// Servir les fichiers statiques
app.use(express.static(path.join(__dirname, 'public')));

// Lancement du serveur
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Serveur lancé sur http://localhost:${PORT}`);
});