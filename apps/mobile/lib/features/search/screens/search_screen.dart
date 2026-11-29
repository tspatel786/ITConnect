import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

class SearchScreen extends StatefulWidget {
  const SearchScreen({super.key});

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  final _ctrl = TextEditingController();
  bool _loading = false;
  List<Map<String, dynamic>> _messages = [];

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Future<void> _search(String q) async {
    final clean = q.trim();
    if (clean.length < 2) {
      setState(() => _messages = []);
      return;
    }
    setState(() => _loading = true);
    try {
      final rows = await Supabase.instance.client
          .from('messages')
          .select('id, content, channel_id, conversation_id, personal_chat_id, created_at')
          .ilike('content', '%$clean%')
          .eq('is_deleted', false)
          .order('created_at', ascending: false)
          .limit(25);
      if (mounted) setState(() => _messages = List<Map<String, dynamic>>.from(rows));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: TextField(
          controller: _ctrl,
          autofocus: true,
          decoration: const InputDecoration(
            hintText: 'Search messages...',
            border: InputBorder.none,
          ),
          onChanged: _search,
        ),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _messages.isEmpty
              ? const Center(child: Text('Type at least 2 characters to search messages'))
              : ListView.separated(
                  itemCount: _messages.length,
                  separatorBuilder: (_, __) => const Divider(height: 1),
                  itemBuilder: (_, idx) {
                    final m = _messages[idx];
                    return ListTile(
                      leading: const Icon(Icons.message_outlined),
                      title: Text(m['content'] as String? ?? '', maxLines: 2, overflow: TextOverflow.ellipsis),
                      onTap: () {
                        if (m['channel_id'] != null) {
                          context.push('/channels/${m['channel_id']}');
                        } else if (m['conversation_id'] != null) {
                          context.push('/messages/${m['conversation_id']}');
                        } else if (m['personal_chat_id'] != null) {
                          context.push('/personal/${m['personal_chat_id']}');
                        }
                      },
                    );
                  },
                ),
    );
  }
}
