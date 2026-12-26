import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

class BlockchainInfoPanel extends StatelessWidget {
  const BlockchainInfoPanel({super.key, required this.onChainRecord, this.simulated = false, this.txHash, this.onChainHash});
  final Map<String, dynamic> onChainRecord;
  final bool simulated;
  final String? txHash;
  final String? onChainHash;
  @override
  Widget build(BuildContext context) {
    final network = onChainRecord['network']?.toString() ?? 'Polygon Amoy';
    final contract = onChainRecord['contractAddress']?.toString() ?? '—';
    final hash = txHash ?? onChainHash ?? '—';
    return Card(child: Padding(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Row(children: [const Expanded(child: Text('Blockchain record', style: TextStyle(fontWeight: FontWeight.bold))), if (simulated) const Chip(label: Text('SIMULATED'))]), const SizedBox(height: 8), Text('Network: $network'), SelectableText('Contract: $contract'), Row(children: [Expanded(child: Text('Hash: $hash', maxLines: 2, overflow: TextOverflow.ellipsis)), IconButton(tooltip: 'Copy hash', onPressed: () => Clipboard.setData(ClipboardData(text: hash)), icon: const Icon(Icons.copy))])])));
  }
}
