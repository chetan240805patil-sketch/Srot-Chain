import 'package:intl/intl.dart';

String formatInr(num value) => NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 2).format(value);
String formatQuantity(num value, String unit) => '${NumberFormat.decimalPattern('en_IN').format(value)} $unit'.trim();
String formatIsoDate(String? iso) {
  if (iso == null || iso.isEmpty) return '—';
  final date = DateTime.tryParse(iso);
  return date == null ? iso : DateFormat('d MMM yyyy, h:mm a', 'en_IN').format(date.toLocal());
}
