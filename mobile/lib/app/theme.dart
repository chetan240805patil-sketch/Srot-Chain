import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

const _themeKey = 'srot-chain-theme';

class AppThemeController extends ChangeNotifier {
  AppThemeController(this._preferences, {ThemeMode mode = ThemeMode.system}) : _mode = mode;
  final SharedPreferences _preferences;
  ThemeMode _mode;
  ThemeMode get mode => _mode;

  static Future<AppThemeController> load() async {
    final preferences = await SharedPreferences.getInstance();
    final saved = preferences.getString(_themeKey);
    final mode = saved == 'light' ? ThemeMode.light : saved == 'dark' ? ThemeMode.dark : ThemeMode.system;
    return AppThemeController(preferences, mode: mode);
  }

  Future<void> setMode(ThemeMode mode) async {
    _mode = mode;
    await _preferences.setString(_themeKey, mode == ThemeMode.light ? 'light' : mode == ThemeMode.dark ? 'dark' : 'system');
    notifyListeners();
  }

  Future<void> toggle() => setMode(_mode == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark);
}

ThemeData lightTheme() => ThemeData(
  useMaterial3: true,
  colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF2F6B3C), brightness: Brightness.light),
  fontFamily: 'Inter',
  scaffoldBackgroundColor: const Color(0xFFF7F8F2),
);

ThemeData darkTheme() => ThemeData(
  useMaterial3: true,
  colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF2F6B3C), brightness: Brightness.dark),
  fontFamily: 'Inter',
  scaffoldBackgroundColor: const Color(0xFF141712),
);
