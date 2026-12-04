// Hoe breed een schip is dat de kaart alleen op lengte opgeeft.
//
// Elke kaart gaf vroeger elk zeeschip 26 meter breedte mee, de maat waar de kades op
// gebouwd zijn. Dat werkt tot een meter of 200; daarboven ligt er een plank in de haven.
// De kromme hieronder loopt door een kustvaarder van 115 m (17 m breed) en een
// containerreus van 400 m (61 m), en houdt daartussen een lengte/breedte van ongeveer
// 6,7 aan — de verhouding van de koopvaardij. Boven de 62 m stopt hij: breder dan dat
// komt de Nieuwe Waterweg niet op.
//
// Binnenvaart, havendienst en alles wat een kaart beter weet, geeft `beam` zelf op.
export const seaBeam = (len) => Math.round(Math.min(62, Math.max(9, 0.131 * len ** 1.025)) * 2) / 2;
