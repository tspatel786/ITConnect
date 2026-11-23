import 'package:flutter/material.dart';
import '../core/constants/app_colors.dart';

class StatusIndicator extends StatelessWidget {
  final String status;
  final double size;
  final bool showBorder;

  const StatusIndicator({
    super.key,
    required this.status,
    this.size = 10,
    this.showBorder = true,
  });

  Color get _statusColor {
    switch (status.toLowerCase()) {
      case 'online':
        return AppColors.online;
      case 'away':
        return AppColors.away;
      case 'dnd':
        return AppColors.dnd;
      case 'offline':
      default:
        return AppColors.offline;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: _statusColor,
        shape: BoxShape.circle,
        border: showBorder
            ? Border.all(
                color: Theme.of(context).scaffoldBackgroundColor,
                width: size > 12 ? 2 : 1.5,
              )
            : null,
      ),
    );
  }
}
