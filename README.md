TomTom Examples - Streamlit App

This folder contains a minimal Streamlit app that embeds the TomTom Maps SDK example showing a 1-mile radius around a fixed center (40.0437166, -75.6579883).

Files:
- `index.html` - HTML scaffold referencing TomTom Maps CDN and a local `map.js`.
- `map.js` - JavaScript to render the map and 1-mile radius polygon.
- `streamlit_app.py` - Streamlit wrapper that inlines `map.js` into `index.html` and renders it via `st.components.v1.html`.
- `requirements.txt` - Python dependencies for the Streamlit app.

Usage:
1. Install dependencies:

```bash
pip install -r tomtom_examples/requirements.txt
```

2. Run the Streamlit app from the repository root:

```bash
streamlit run tomtom_examples/streamlit_app.py
```

3. Enter your TomTom API key in the input field and the map will load.

Notes:
- The app inlines `map.js` into the HTML; no additional web server is required.
- The app uses the TomTom Maps SDK from CDN; make sure the host can access the CDN.
