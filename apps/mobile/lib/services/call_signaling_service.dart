import 'dart:async';

import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../core/constants/app_colors.dart';
import '../widgets/user_avatar.dart';

class CallSignalingService {
  CallSignalingService._();
  static final CallSignalingService instance = CallSignalingService._();

  RealtimeChannel? _incomingChannel;

  /// Subscribe to incoming contact calls on `calls-user-<userId>`.
  void subscribeToIncomingCalls(
    String userId,
    void Function(Map<String, dynamic> signal) onIncomingCall,
  ) {
    _incomingChannel?.unsubscribe();
    final client = Supabase.instance.client;
    _incomingChannel = client
        .channel(
          'calls-user-$userId',
          opts: const RealtimeChannelConfig(self: false),
        )
        .onBroadcast(
          event: 'incoming-call',
          callback: (payload) => onIncomingCall(Map<String, dynamic>.from(payload)),
        )
        .subscribe();
  }

  void disposeIncomingCalls() {
    _incomingChannel?.unsubscribe();
    _incomingChannel = null;
  }

  Future<void> sendIncomingCall(Map<String, dynamic> payload) async {
    final targetUserId = payload['targetUserId'] as String?;
    if (targetUserId == null || targetUserId.isEmpty) return;
    final client = Supabase.instance.client;
    final channel = client.channel(
      'calls-user-$targetUserId',
      opts: const RealtimeChannelConfig(self: false),
    );
    final ready = Completer<void>();
    channel.subscribe((status, _) {
      if (status == RealtimeSubscribeStatus.subscribed && !ready.isCompleted) {
        ready.complete();
      }
    });
    await ready.future.timeout(
      const Duration(seconds: 3),
      onTimeout: () {},
    );
    await channel.sendBroadcastMessage(
      event: 'incoming-call',
      payload: payload,
    );
    Future<void>.delayed(const Duration(seconds: 3), () {
      channel.unsubscribe();
    });
  }

  Future<void> sendCallResponse(String callId, String type) async {
    final client = Supabase.instance.client;
    final channel = client.channel(
      'call-session-$callId',
      opts: const RealtimeChannelConfig(self: false),
    );
    final ready = Completer<void>();
    channel.subscribe((status, _) {
      if (status == RealtimeSubscribeStatus.subscribed && !ready.isCompleted) {
        ready.complete();
      }
    });
    await ready.future.timeout(
      const Duration(seconds: 3),
      onTimeout: () {},
    );
    await channel.sendBroadcastMessage(
      event: 'call-response',
      payload: {'callId': callId, 'type': type},
    );
    Future<void>.delayed(const Duration(seconds: 3), () {
      channel.unsubscribe();
    });
  }

  /// Opens an in-app ringing / active contact call bottom sheet synced with `call-session-<callId>`.
  Future<void> showContactCallSheet(
    BuildContext context, {
    required String callId,
    required bool isCaller,
    required String callType,
    required String peerName,
    String? peerAvatarUrl,
    Map<String, dynamic>? outgoingPayload,
  }) async {
    final client = Supabase.instance.client;
    String status = isCaller ? 'calling' : 'connected';
    int seconds = 0;
    bool muted = false;
    bool speaker = callType == 'video';
    bool closed = false;

    final sessionChannel = client.channel(
      'call-session-$callId',
      opts: const RealtimeChannelConfig(self: false),
    );

    if (isCaller && outgoingPayload != null) {
      await sendIncomingCall(outgoingPayload);
    } else if (!isCaller) {
      await sendCallResponse(callId, 'accepted');
    }

    if (!context.mounted) return;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      isDismissible: false,
      backgroundColor: const Color(0xFF0F172A),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) {
        Timer? callTimer;
        Timer? ringTimer;
        bool initialized = false;

        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            if (!initialized) {
              initialized = true;

              sessionChannel
                  .onBroadcast(
                    event: 'call-response',
                    callback: (payload) {
                      final type = payload['type'] as String?;
                      if (!ctx.mounted || closed) return;
                      if (type == 'accepted' || type == 'ready') {
                        ringTimer?.cancel();
                        setSheetState(() => status = 'connected');
                      } else if (type == 'declined' || type == 'ended') {
                        closed = true;
                        callTimer?.cancel();
                        ringTimer?.cancel();
                        sessionChannel.unsubscribe();
                        Navigator.pop(ctx);
                      }
                    },
                  )
                  .subscribe((subStatus, _) {
                if (subStatus == RealtimeSubscribeStatus.subscribed && !isCaller) {
                  sendCallResponse(callId, 'ready');
                }
              });

              if (isCaller && outgoingPayload != null) {
                ringTimer = Timer.periodic(const Duration(seconds: 3), (_) {
                  if (status == 'connected' || closed) {
                    ringTimer?.cancel();
                    return;
                  }
                  sendIncomingCall({
                    ...outgoingPayload,
                    'timestamp': DateTime.now().millisecondsSinceEpoch,
                  });
                });
              }

              callTimer = Timer.periodic(const Duration(seconds: 1), (_) {
                if (!ctx.mounted || closed) return;
                if (status == 'connected') {
                  setSheetState(() => seconds++);
                }
              });
            }

            final mm = (seconds ~/ 60).toString().padLeft(2, '0');
            final ss = (seconds % 60).toString().padLeft(2, '0');

            return SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(24, 28, 24, 28),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      callType == 'video' ? 'VIDEO CALL' : 'VOICE CALL',
                      style: const TextStyle(
                        color: Color(0xFF10B981),
                        fontSize: 11,
                        letterSpacing: 1.5,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 20),
                    UserAvatar(
                      name: peerName,
                      avatarUrl: peerAvatarUrl,
                      radius: 44,
                    ),
                    const SizedBox(height: 16),
                    Text(
                      peerName,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 22,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      status == 'connected' ? 'Connected · $mm:$ss' : 'Ringing...',
                      style: TextStyle(
                        color: status == 'connected'
                            ? Colors.greenAccent
                            : Colors.white70,
                        fontSize: 14,
                        fontFamily: status == 'connected' ? 'monospace' : null,
                      ),
                    ),
                    const SizedBox(height: 28),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                      children: [
                        IconButton.filled(
                          style: IconButton.styleFrom(
                            backgroundColor:
                                muted ? Colors.redAccent : Colors.white12,
                            padding: const EdgeInsets.all(14),
                          ),
                          icon: Icon(
                            muted ? Icons.mic_off : Icons.mic,
                            color: Colors.white,
                          ),
                          onPressed: () => setSheetState(() => muted = !muted),
                        ),
                        IconButton.filled(
                          style: IconButton.styleFrom(
                            backgroundColor: speaker
                                ? AppColors.primary
                                : Colors.white12,
                            padding: const EdgeInsets.all(14),
                          ),
                          icon: Icon(
                            speaker ? Icons.volume_up : Icons.hearing,
                            color: Colors.white,
                          ),
                          onPressed: () =>
                              setSheetState(() => speaker = !speaker),
                        ),
                        IconButton.filled(
                          style: IconButton.styleFrom(
                            backgroundColor: Colors.red,
                            padding: const EdgeInsets.all(16),
                          ),
                          icon: const Icon(
                            Icons.call_end,
                            color: Colors.white,
                            size: 28,
                          ),
                          onPressed: () async {
                            closed = true;
                            callTimer?.cancel();
                            ringTimer?.cancel();
                            sessionChannel.unsubscribe();
                            await sendCallResponse(callId, 'ended');
                            if (ctx.mounted) Navigator.pop(ctx);
                          },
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
}
