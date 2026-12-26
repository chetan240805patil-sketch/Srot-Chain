import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'theme.dart';

final themeControllerProvider = ChangeNotifierProvider<AppThemeController>((ref) {
  throw StateError('ThemeController must be initialized before app creation');
});
