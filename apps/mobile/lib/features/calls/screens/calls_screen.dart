import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/extensions/context_extensions.dart';
import '../../../providers/auth_provider.dart';
import '../../../providers/workspace_provider.dart';
import '../../../widgets/empty_state.dart';

class CallsScreen extends ConsumerStatefulWidget {
  const CallsScreen({super.key});

  @override
  ConsumerState<CallsScreen> createState() => _CallsScreenState();
}

class _CallsScreenState extends ConsumerState<CallsScreen> {
  bool _loading = true;
  bool _creating = false;
  List<Map<String, dynamic>> _meetings = [];

  @override
  void initState() {
    super.initState();
    _loadMeetings();
  }

  Future<void> _loadMeetings() async {
    final ws = ref.read(currentWorkspaceProvider);
    if (ws == null) {
      if (mounted) setState(() => _loading = false);
      return;
    }

    setState(() => _loading = true);
    try {
      final rows = await Supabase.instance.client
          .from('meetings')
          .select()
          .eq('workspace_id', ws.id)
          .order('created_at', ascending: false)
          .limit(30);
      if (mounted) {
        setState(() {
          _meetings = List<Map<String, dynamic>>.from(rows);
        });
      }
    } catch (_) {
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _startMeeting({String type = 'video'}) async {
    final ws = ref.read(currentWorkspaceProvider);
    final user = ref.read(currentUserProvider);
    if (ws == null || user == null) {
      context.showSnackBar('Select a workspace first', isError: true);
      return;
    }

    setState(() => _creating = true);
    try {
      final client = Supabase.instance.client;
      final created = await client
          .from('meetings')
          .insert({
            'workspace_id': ws.id,
            'host_id': user.id,
            'title': type == 'audio' ? 'Audio Huddle' : 'Instant Video Meeting',
            'type': type,
            'status': 'active',
            'started_at': DateTime.now().toIso8601String(),
          })
          .select()
          .single();

      try {
        await client.functions.invoke(
          'create-meeting-room',
          body: {'meeting_id': created['id']},
        );
      } catch (_) {}

      await _loadMeetings();
      if (mounted) {
        context.showSnackBar('Meeting room "${created['title']}" is live!');
      }
    } catch (e) {
      if (mounted) {
        context.showSnackBar('Failed to start meeting: $e', isError: true);
      }
    } finally {
      if (mounted) setState(() => _creating = false);
    }
  }

  Future<void> _joinMeeting(Map<String, dynamic> meeting) async {
    final user = ref.read(currentUserProvider);
    if (user == null) return;
    try {
      final client = Supabase.instance.client;
      await client.from('meeting_participants').upsert({
        'meeting_id': meeting['id'],
        'user_id': user.id,
        'role': meeting['host_id'] == user.id ? 'host' : 'participant',
        'joined_at': DateTime.now().toIso8601String(),
      }, onConflict: 'meeting_id,user_id');

      try {
        await client.functions.invoke(
          'create-meeting-room',
          body: {'meeting_id': meeting['id']},
        );
      } catch (_) {}

      if (mounted) {
        context.showSnackBar('Joined "${meeting['title']}"');
      }
    } catch (e) {
      if (mounted) context.showSnackBar('Could not join: $e', isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Calls & Meetings',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.add_call),
            tooltip: 'Start Audio Call',
            onPressed: _creating ? null : () => _startMeeting(type: 'audio'),
          ),
          IconButton(
            icon: const Icon(Icons.refresh_rounded),
            tooltip: 'Refresh',
            onPressed: _loadMeetings,
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _meetings.isEmpty
              ? EmptyState(
                  icon: Icons.phone_in_talk_rounded,
                  title: 'No Recent Calls',
                  description: 'Start high-definition voice or video meetings powered by LiveKit.',
                  actionLabel: 'Start New Call',
                  onAction: () => _startMeeting(type: 'video'),
                )
              : RefreshIndicator(
                  onRefresh: _loadMeetings,
                  child: ListView.separated(
                    padding: const EdgeInsets.all(16),
                    itemCount: _meetings.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 10),
                    itemBuilder: (_, idx) {
                      final m = _meetings[idx];
                      final status = m['status'] as String? ?? 'scheduled';
                      final isLive = status == 'active';
                      final createdAt = DateTime.tryParse((m['created_at'] ?? '').toString());
                      return Card(
                        child: ListTile(
                          leading: CircleAvatar(
                            backgroundColor: isLive
                                ? Colors.green.withOpacity(0.15)
                                : AppColors.primary.withOpacity(0.1),
                            child: Icon(
                              m['type'] == 'audio'
                                  ? Icons.phone_rounded
                                  : Icons.videocam_rounded,
                              color: isLive ? Colors.green : AppColors.primary,
                            ),
                          ),
                          title: Text(
                            m['title'] as String? ?? 'Meeting',
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                          subtitle: Text(
                            '${status.toUpperCase()} · ${createdAt != null ? DateFormat('MMM d, h:mm a').format(createdAt) : ''}',
                            style: const TextStyle(fontSize: 12),
                          ),
                          trailing: isLive || status == 'scheduled'
                              ? FilledButton(
                                  onPressed: () => _joinMeeting(m),
                                  child: const Text('Join'),
                                )
                              : const Icon(Icons.check_circle_outline, size: 18),
                        ),
                      );
                    },
                  ),
                ),
      floatingActionButton: FloatingActionButton(
        onPressed: _creating ? null : () => _startMeeting(type: 'video'),
        backgroundColor: AppColors.primary,
        child: _creating
            ? const SizedBox(
                width: 22,
                height: 22,
                child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2),
              )
            : const Icon(Icons.video_call_rounded, color: Colors.white),
      ),
    );
  }
}
