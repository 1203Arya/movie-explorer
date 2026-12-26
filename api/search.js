module.exports = async function (req, res) {
    const key = process.env.OMDB_API_KEY;
    const query = String(req.query.s || "").trim();
    const page = Number(req.query.page || 1);

    if (!query || query.length > 100 || !Number.isInteger(page) || page < 1 || page > 100) {
        return res.status(400).json({ Response: "False", Error: "Invalid search." });
    }
    if (!key) {
        return res.status(500).json({ Response: "False", Error: "Search is not configured." });
    }

    try {
        const params = new URLSearchParams({ apikey: key, s: query, page: String(page) });
        const response = await fetch("https://www.omdbapi.com/?" + params);
        if (!response.ok) throw new Error("OMDb returned " + response.status);
        const data = await response.json();
        res.setHeader("Cache-Control", "s-maxage=86400");
        return res.status(200).json(data);
    } catch (err) {
        return res.status(502).json({ Response: "False", Error: "OMDb is unavailable." });
    }
};
