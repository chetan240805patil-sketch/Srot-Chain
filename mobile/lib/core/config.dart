class AppConfig {
  static const useMock = bool.fromEnvironment('SROT_USE_MOCK', defaultValue: true);
  static const apiUrl = String.fromEnvironment('SROT_API_URL', defaultValue: 'http://localhost:4000/api');
  static const mapTileUrl = String.fromEnvironment('SROT_MAP_TILE_URL', defaultValue: '');
  static const mapApiKey = String.fromEnvironment('SROT_MAP_API_KEY', defaultValue: '');
}
