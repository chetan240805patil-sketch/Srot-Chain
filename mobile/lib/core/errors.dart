class ApiException implements Exception {
  ApiException(this.status, this.message, {this.details, this.code});

  final int status;
  final String message;
  final Object? details;
  final String? code;

  @override
  String toString() => message;
}

ApiException normalizeApiError(Object error) {
  if (error is ApiException) return error;
  return ApiException(0, 'Unable to complete the request. Check your connection and try again.');
}
