const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const bodyParser = require('body-parser');
const nodemailer = require('nodemailer');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static('.')); // Serve static files from current dir

// Database Setup
const db = new sqlite3.Database('./subscribers.db', (err) => {
    if (err) {
        console.error('Error opening database:', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        db.run(`CREATE TABLE IF NOT EXISTS subscribers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`, (err) => {
            if (err) {
                console.error('Error creating table:', err.message);
            }
        });
    }
});

// Email configuration (using Ethereal for testing)
// In production, replace with real credentials (e.g., SendGrid, Gmail)
let transporter;

const createTransporter = async () => {
    // Generate test SMTP service account from ethereal.email
    // Only needed if you don't have a real mail account for testing
    let testAccount = await nodemailer.createTestAccount();

    transporter = nodemailer.createTransport({
        host: "smtp.ethereal.email",
        port: 587,
        secure: false, // true for 465, false for other ports
        auth: {
            user: testAccount.user, // generated ethereal user
            pass: testAccount.pass, // generated ethereal password
        },
    });

    console.log('Ethereal mail transporter ready');
};

createTransporter().catch(console.error);

// Routes
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'final.html'));
});

app.post('/api/subscribe', (req, res) => {
    const { email } = req.body;

    if (!email) {
        return res.status(400).json({ error: 'Email is required' });
    }

    const stmt = db.prepare('INSERT INTO subscribers (email) VALUES (?)');
    stmt.run(email, async function (err) {
        if (err) {
            if (err.message.includes('UNIQUE constraint failed')) {
                return res.status(409).json({ error: 'Email already subscribed' });
            }
            return res.status(500).json({ error: err.message });
        }

        // Send confirmation email
        try {
            if (transporter) {
                let info = await transporter.sendMail({
                    from: '"Vibe Code Team" <hello@vibecode.dev>', // sender address
                    to: email, // list of receivers
                    subject: "Welcome to Vibe Code! 🚀", // Subject line
                    text: "You are on the list! We will notify you when we launch.", // plain text body
                    html: "<b>You are on the list!</b><br>We will notify you when we launch.", // html body
                });

                console.log("Message sent: %s", info.messageId);
                console.log("Preview URL: %s", nodemailer.getTestMessageUrl(info));
            } else {
                console.log(`Simulated email sent to ${email}`);
            }
        } catch (emailErr) {
            console.error('Error sending email:', emailErr);
            // Don't fail the request if email fails, just log it
        }

        res.json({
            message: 'Successfully subscribed',
            id: this.lastID
        });
    });
    stmt.finalize();
});

app.get('/api/subscribers', (req, res) => {
    db.all("SELECT * FROM subscribers ORDER BY created_at DESC", [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
