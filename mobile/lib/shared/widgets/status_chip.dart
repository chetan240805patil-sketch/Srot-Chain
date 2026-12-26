import 'package:flutter/material.dart';

class StatusChip extends StatelessWidget {
  const StatusChip(this.status, {super.key});
  final String status;
  @override
  Widget build(BuildContext context) => Chip(label: Text(status.replaceAll('_', ' ').toUpperCase()), backgroundColor: Theme.of(context).colorScheme.surfaceContainerHighest);
}
