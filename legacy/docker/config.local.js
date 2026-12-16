// Nur für den lokalen Docker-Betrieb: Anmeldung und Daten laufen über denselben
// nginx wie die Website (/auth/v1 und /rest/v1). Der Schlüssel ist der öffentliche
// Standard-Demo-Schlüssel von Supabase und gilt nur lokal.
window.PORTAL_CONFIG = Object.freeze({
  url: window.location.origin,
  publishableKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'
});
