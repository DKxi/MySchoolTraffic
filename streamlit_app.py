import os
import streamlit as st
import pathlib
import html

from streamlit.components.v1 import html as st_html

BASE_DIR = pathlib.Path(__file__).parent
INDEX_PATH = BASE_DIR / 'index.html'
MAP_JS_PATH = BASE_DIR / 'map.js'

st.set_page_config(page_title='TomTom 1-mile Radius', layout='wide')

st.title('TomTom 1-mile Radius Map (Streamlit)')

api_key = st.text_input('TomTom API Key', type='password')
show_key = st.checkbox('Show API key', value=False)
if show_key:
    st.write('API key:', api_key)

height = st.slider('Map height (px)', min_value=400, max_value=1200, value=700)

if not INDEX_PATH.exists() or not MAP_JS_PATH.exists():
    st.error('Required files index.html or map.js not found in tomtom_examples folder.')
else:
    index_html = INDEX_PATH.read_text(encoding='utf-8')
    map_js = MAP_JS_PATH.read_text(encoding='utf-8')

    # Replace placeholder API key in JS if provided
    if api_key:
        map_js = map_js.replace("YOUR_TOMTOM_API_KEY", api_key)

    # Inline the map.js by replacing the <script src="map.js"></script> tag (if present)
    if '<script src="map.js"></script>' in index_html:
        index_html = index_html.replace('<script src="map.js"></script>', f'<script>\n{map_js}\n</script>')
    else:
        # Append inline script before closing body
        index_html = index_html.replace('</body>', f'<script>\n{map_js}\n</script>\n</body>')

    # If the index contains the API key placeholder in other places, replace conservatively
    index_html = index_html.replace('YOUR_TOMTOM_API_KEY', api_key if api_key else 'YOUR_TOMTOM_API_KEY')

    if not api_key:
        st.warning('Enter a real TomTom API key above. The map will not render without a valid key.')

    st.markdown('Replace the API key above then wait a moment for the map to load.')

    # Render the combined HTML using Streamlit components
    st_html(index_html, height=height, scrolling=True)
