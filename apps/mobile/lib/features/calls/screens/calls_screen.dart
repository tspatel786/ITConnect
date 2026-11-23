import 'package:flutter/material.dart';
import '../../../../widgets/empty_state.dart';
import '../../../../core/constants/app_colors.dart';

class CallsScreen extends StatelessWidget {
  const CallsScreen({super.key});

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
            tooltip: 'Start Call',
            onPressed: () {},
          ),
        ],
      ),
      body: EmptyState(
        icon: Icons.phone_in_talk_rounded,
        title: 'No Recent Calls',
        description: 'Start high-definition voice or video meetings powered by LiveKit.',
        actionLabel: 'Start New Call',
        onAction: () {},
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: () {},
        backgroundColor: AppColors.primary,
        child: const Icon(Icons.video_call_rounded, color: Colors.white),
      ),
    );
  }
}
