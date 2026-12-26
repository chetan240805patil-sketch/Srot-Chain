import 'package:flutter/material.dart';

class RoleBadge extends StatelessWidget {
  const RoleBadge(this.role, {super.key});
  final String role;
  @override
  Widget build(BuildContext context) {
    final color = switch (role) { 'farmer' => const Color(0xFF2F6B3C), 'distributor' => const Color(0xFFB9762A), 'transporter' => const Color(0xFFBC4238), 'factory' => const Color(0xFF35659B), _ => const Color(0xFF6A5AA8) };
    return Chip(label: Text(role.toUpperCase()), side: BorderSide(color: color), labelStyle: TextStyle(color: color, fontWeight: FontWeight.w700));
  }
}
