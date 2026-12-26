import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../app/providers.dart';
import '../../core/errors.dart';
import '../../shared/widgets/blockchain_info_panel.dart';
import '../../shared/widgets/empty_state.dart';
import '../../shared/widgets/error_state.dart';
import '../../shared/widgets/loading_state.dart';

class VerifyPage extends ConsumerStatefulWidget {
  const VerifyPage({super.key});
  @override
  ConsumerState<VerifyPage> createState() => _VerifyPageState();
}
class _VerifyPageState extends ConsumerState<VerifyPage> {
  final _id = TextEditingController(text: 'PB-2026-0147');
  bool _loading = false;
  String? _error;
  Map<String, dynamic>? _result;

  @override
  void dispose() { _id.dispose(); super.dispose(); }

  Future<void> _lookup() async {
    setState(() { _loading = true; _error = null; });
    try {
      final result = await ref.read(verifyRepositoryProvider).lookup(_id.text);
      if (mounted) setState(() => _result = result);
    } catch (error) {
      final apiError = normalizeApiError(error);
      if (mounted) setState(() { _error = apiError.message; _result = null; });
    } finally { if (mounted) setState(() => _loading = false); }
  }

  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Verify Batch'), leading: IconButton(onPressed: () => context.go('/login'), icon: const Icon(Icons.arrow_back))), body: SafeArea(child: ListView(padding: const EdgeInsets.all(20), children: [TextField(controller: _id, decoration: const InputDecoration(labelText: 'Batch ID', border: OutlineInputBorder(), prefixIcon: Icon(Icons.qr_code))), const SizedBox(height: 12), FilledButton(onPressed: _loading ? null : _lookup, style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(48)), child: const Text('Verify')), const SizedBox(height: 16), if (_loading) const LoadingState(label: 'Checking ledger…') else if (_error != null) ErrorState(message: _error!, onRetry: _lookup) else if (_result == null) const EmptyState(message: 'Enter a batch ID to verify its chain of custody.') else _buildResult()]));

  Widget _buildResult() {
    final batch = _result!['batch'] as Map<String, dynamic>? ?? {};
    final record = _result!['onChainRecord'] as Map<String, dynamic>? ?? {};
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [Card(child: Padding(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('${batch['id']} verified', style: Theme.of(context).textTheme.titleLarge), const SizedBox(height: 8), Text('Crop: ${batch['crop'] ?? '—'}'), Text('Grade: ${batch['grade'] ?? '—'}'), Text('Quantity: ${batch['declared'] ?? '—'} ${batch['unit'] ?? ''}')])), const SizedBox(height: 12), BlockchainInfoPanel(onChainRecord: record, simulated: true, onChainHash: _result!['onChainHash']?.toString())]);
  }
}
