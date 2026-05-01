const express = require('express');
const multer = require('multer');
const axios = require('axios');
const { createClient } = require('@supabase/supabase-js');
const FormData = require('form-data');

const app = express();
const upload = multer();
const PORT = process.env.PORT || 3000;

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
const ML_URL = process.env.ML_URL;
const GROQ_KEY = process.env.GROQ_KEY;

app.post('/process', upload.single('file'), async (req, res) => {
    try {
        const file = req.file;
        if (!file) return res.status(400).json({ error: 'No file uploaded' });

        // 1. Upload ke Supabase
        const fileName = `data/${Date.now()}_${file.originalname}`;
        await supabase.storage.from('uploads').upload(fileName, file.buffer);

        // 2. Kirim ke ML Colab lu
        const form = new FormData();
        form.append('file', file.buffer, { filename: file.originalname });
        const mlRes = await axios.post(ML_URL, form, { headers: form.getHeaders(), timeout: 90000 });
        const mlData = mlRes.data;

        // 3. Minta Groq jelasin kayak contoh SS lu
        const prompt = `Kamu adalah AI Data Analyst expert. Buatkan penjelasan dari hasil analisa data ini dengan format persis seperti ini:

SUMMARY
[ringkasan data: total baris, kolom, anomali, sentimen]

ANOMALY FLAGS
[jelaskan anomali apa aja, variabel apa, indikasinya apa]

SENTIMENT ANALYSIS
[jelaskan pola sentimen, indikasinya apa]

RECOMMENDATIONS
[3 rekomendasi bernomor untuk improve data & kepuasan]

STRATEGY
[strategi jangka pendek dan jangka panjang]

Gunakan bahasa Indonesia yang santai tapi profesional. Data JSON: ${JSON.stringify(mlData)}`;

        const groqRes = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
            model: 'llama-3.3-70b-versatile',
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.7
        }, { headers: { 'Authorization': `Bearer ${GROQ_KEY}` } });

        res.json({
            filename: file.originalname,
            ai_explanation: groqRes.data.choices[0].message.content
        });

    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/', (req, res) => res.send('Data Analyzer Backend OK'));
app.listen(PORT, () => console.log(`Running on ${PORT}`));
