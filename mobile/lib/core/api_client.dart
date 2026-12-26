import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'config.dart';
import 'errors.dart';

class ApiClient {
  ApiClient({FlutterSecureStorage? storage}) : _storage = storage ?? const FlutterSecureStorage() {
    _dio = Dio(BaseOptions(baseUrl: AppConfig.apiUrl, headers: {'Accept': 'application/json'}));
    _dio.interceptors.add(InterceptorsWrapper(onRequest: (options, handler) async {
      final token = await _storage.read(key: 'srot-chain-access-token');
      if (token != null) options.headers['Authorization'] = 'Bearer $token';
      handler.next(options);
    }));
  }

  final FlutterSecureStorage _storage;
  late final Dio _dio;
  Future<Dio> get client async => _dio;

  Future<Map<String, dynamic>> get(String path, {bool public = false}) async {
    return _request(() => _dio.get(path));
  }

  Future<Map<String, dynamic>> post(String path, Object? data, {bool public = false}) async {
    return _request(() => _dio.post(path, data: data));
  }

  Future<Map<String, dynamic>> _request(Future<Response<dynamic>> Function() operation) async {
    try {
      final response = await operation();
      final data = response.data;
      if (data is Map<String, dynamic>) return data;
      if (data is Map) return Map<String, dynamic>.from(data);
      return {'data': data};
    } on DioException catch (error) {
      final response = error.response;
      final data = response?.data;
      final message = data is Map ? (data['message']?.toString() ?? '') : '';
      throw ApiException(response?.statusCode ?? 0, message.isEmpty ? 'Request failed. Please try again.' : message,
          details: data is Map ? data['details'] : null);
    } catch (error) {
      throw normalizeApiError(error);
    }
  }
}
