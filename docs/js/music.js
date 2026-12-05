// Música: enlaces a playlists de Spotify. Sin IDs inventados: las sugeridas son BÚSQUEDAS de Spotify (siempre funcionan);
// la usuaria puede agregar las suyas (solo https://open.spotify.com/…), guardadas en settings.playlists.
export const SPOTIFY_PREFIX = 'https://open.spotify.com/';
const search = q => `${SPOTIFY_PREFIX}search/${encodeURIComponent(q)}/playlists`;
export const SUGGESTED = [
  ['Entrenamiento en casa', 'entrenamiento en casa'],
  ['Pilates', 'pilates'],
  ['Glúteos workout', 'glúteos workout'],
  ['Cardio suave / ciclismo', 'cardio suave ciclismo'],
  ['Estiramiento y calma', 'estiramiento y calma'],
  ['Reggaetón workout', 'reggaetón workout'],
].map(([name, q], i) => ({ id: 's' + i, name, url: search(q) }));
export const validSpotifyURL = u => { try { const x = new URL(String(u).trim()); return x.protocol === 'https:' && x.hostname === 'open.spotify.com'; } catch (e) { return false; } };
// Insignia verde circular con tres arcos (forma de la marca para enlazar a Spotify), dibujada aquí; sin archivos de logo.
export const spotifyBadge = (cls = '') => `<svg viewBox="0 0 24 24" class="i sp-badge ${cls}" role="img" aria-label="Spotify"><circle cx="12" cy="12" r="12" fill="#1ED760"/><g fill="none" stroke="#0B0B0B" stroke-linecap="round"><path d="M5.6 8.9C10.2 7.3 15.2 7.8 18.9 10" stroke-width="2.1"/><path d="M6.4 12.5c3.6-1.1 7.4-.8 10.6 1" stroke-width="1.8"/><path d="M7.2 15.8c2.9-.8 5.7-.6 8.2.8" stroke-width="1.5"/></g></svg>`;
