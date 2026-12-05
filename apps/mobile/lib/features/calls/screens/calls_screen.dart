import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:url_launcher/url_launcher.dart';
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
        await _openLiveRoomSheet(created);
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
        'left_at': null,
      }, onConflict: 'meeting_id,user_id');

      try {
        await client.functions.invoke(
          'create-meeting-room',
          body: {'meeting_id': meeting['id']},
        );
      } catch (_) {}

      if (mounted) {
        await _openLiveRoomSheet(meeting);
      }
    } catch (e) {
      if (mounted) context.showSnackBar('Could not join: $e', isError: true);
    }
  }

  Future<void> _openLiveRoomSheet(Map<String, dynamic> meeting) async {
    final user = ref.read(currentUserProvider);
    final ws = ref.read(currentWorkspaceProvider);
    if (user == null) return;

    final meetingId = meeting['id'] as String;
    final isHost = meeting['host_id'] == user.id;
    bool muted = false;
    int secondsElapsed = 0;
    List<Map<String, dynamic>> participants = [];

    Future<void> refreshParticipants(StateSetter setSheetState) async {
      try {
        final rows = await Supabase.instance.client
            .from('meeting_participants')
            .select('*, profiles(full_name)')
            .eq('meeting_id', meetingId);
        if (mounted) {
          setSheetState(() {
            participants = List<Map<String, dynamic>>.from(rows)
                .where((p) => p['left_at'] == null)
                .toList();
          });
        }
      } catch (_) {}
    }

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      isDismissible: false,
      backgroundColor: const Color(0xFF0F172A),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) {
        Timer? timer;
        bool initialized = false;
        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            if (!initialized) {
              initialized = true;
              refreshParticipants(setSheetState);
              timer = Timer.periodic(const Duration(seconds: 1), (_) {
                if (!ctx.mounted) return;
                setSheetState(() => secondsElapsed++);
                if (secondsElapsed % 5 == 0) {
                  refreshParticipants(setSheetState);
                }
              });
            }

            final mm = (secondsElapsed ~/ 60).toString().padLeft(2, '0');
            final ss = (secondsElapsed % 60).toString().padLeft(2, '0');

            return SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: Colors.green.withOpacity(0.2),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: const Text(
                            'LIVE',
                            style: TextStyle(
                              color: Colors.greenAccent,
                              fontSize: 11,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            meeting['title'] as String? ?? 'Meeting Room',
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 16,
                              fontWeight: FontWeight.bold,
                            ),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        Text(
                          '$mm:$ss',
                          style: const TextStyle(
                            color: Colors.white70,
                            fontFamily: 'monospace',
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: Text(
                        'Participants (${participants.length})',
                        style: const TextStyle(
                            color: Colors.white70, fontSize: 12),
                      ),
                    ),
                    const SizedBox(height: 8),
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxHeight: 160),
                      child: ListView.builder(
                        shrinkWrap: true,
                        itemCount: participants.length,
                        itemBuilder: (_, idx) {
                          final p = participants[idx];
                          final prof = p['profiles'] as Map<String, dynamic>?;
                          final pName =
                              prof?['full_name'] as String? ?? 'Member';
                          return ListTile(
                            dense: true,
                            contentPadding: EdgeInsets.zero,
                            leading: CircleAvatar(
                              radius: 14,
                              backgroundColor: AppColors.primary,
                              child: Text(
                                pName.substring(0, 1).toUpperCase(),
                                style: const TextStyle(
                                    color: Colors.white, fontSize: 12),
                              ),
                            ),
                            title: Text(
                              pName,
                              style: const TextStyle(
                                  color: Colors.white, fontSize: 13),
                            ),
                            trailing: p['is_muted'] == true
                                ? const Icon(Icons.mic_off,
                                    color: Colors.redAccent, size: 16)
                                : const Icon(Icons.mic,
                                    color: Colors.greenAccent, size: 16),
                          );
                        },
                      ),
                    ),
                    const SizedBox(height: 16),
                    if (ws != null)
                      OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(
                          foregroundColor: Colors.white,
                          side: const BorderSide(color: Colors.white24),
                        ),
                        icon: const Icon(Icons.open_in_browser_rounded,
                            size: 18),
                        label: const Text('Open Full Web Video Room'),
                        onPressed: () {
                          final uri = Uri.parse(
                              'https://itconnect-web.onrender.com/w/${ws.id}/meetings?join=$meetingId');
                          launchUrl(uri, mode: LaunchMode.externalApplication);
                        },
                      ),
                    const SizedBox(height: 14),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                      children: [
                        IconButton.filled(
                          style: IconButton.styleFrom(
                            backgroundColor:
                                muted ? Colors.redAccent : Colors.white12,
                          ),
                          icon: Icon(
                            muted ? Icons.mic_off : Icons.mic,
                            color: Colors.white,
                          ),
                          onPressed: () async {
                            final next = !muted;
                            setSheetState(() => muted = next);
                            await Supabase.instance.client
                                .from('meeting_participants')
                                .update({'is_muted': next})
                                .eq('meeting_id', meetingId)
                                .eq('user_id', user.id);
                          },
                        ),
                        FilledButton.icon(
                          style: FilledButton.styleFrom(
                              backgroundColor: Colors.red),
                          icon: const Icon(Icons.call_end),
                          label: const Text('Leave'),
                          onPressed: () async {
                            timer?.cancel();
                            await Supabase.instance.client
                                .from('meeting_participants')
                                .update({
                                  'left_at': DateTime.now().toIso8601String()
                                })
                                .eq('meeting_id', meetingId)
                                .eq('user_id', user.id);
                            if (ctx.mounted) Navigator.pop(ctx);
                          },
                        ),
                        if (isHost)
                          TextButton(
                            onPressed: () async {
                              timer?.cancel();
                              await Supabase.instance.client
                                  .from('meetings')
                                  .update({
                                    'status': 'ended',
                                    'ended_at':
                                        DateTime.now().toIso8601String(),
                                  })
                                  .eq('id', meetingId);
                              if (ctx.mounted) Navigator.pop(ctx);
                              await _loadMeetings();
                            },
                            child: const Text(
                              'End All',
                              style: TextStyle(color: Colors.redAccent),
                            ),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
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
                  description:
                      'Start high-definition voice or video meetings.',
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
                      final createdAt =
                          DateTime.tryParse((m['created_at'] ?? '').toString());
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
                              : const Icon(Icons.check_circle_outline,
                                  size: 18),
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
                child: CircularProgressIndicator(
                    color: Colors.white, strokeWidth: 2),
              )
            : const Icon(Icons.video_call_rounded, color: Colors.white),
      ),
    );
  }
}
