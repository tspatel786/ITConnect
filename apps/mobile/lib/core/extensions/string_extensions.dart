extension StringExtensions on String {
  /// Capitalizes the first letter of the string.
  String capitalize() {
    if (isEmpty) return this;
    return '${this[0].toUpperCase()}${substring(1)}';
  }

  /// Returns 1 or 2 uppercase initials from a full name (e.g., "John Doe" -> "JD").
  String get initials {
    final trimmed = trim();
    if (trimmed.isEmpty) return '?';
    final parts = trimmed.split(RegExp(r'\s+'));
    if (parts.length >= 2) {
      final first = parts[0].isNotEmpty ? parts[0][0].toUpperCase() : '';
      final second = parts[1].isNotEmpty ? parts[1][0].toUpperCase() : '';
      return '$first$second';
    }
    return parts[0].isNotEmpty ? parts[0][0].toUpperCase() : '?';
  }

  /// Checks if string is a valid email format.
  bool get isValidEmail {
    final emailRegex = RegExp(
      r'^[a-zA-Z0-9.!#$%&’*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*$',
    );
    return emailRegex.hasMatch(trim());
  }

  /// Formats snake_case or slug to title case.
  String toTitleCase() {
    if (isEmpty) return this;
    return split(RegExp(r'[\s_-]+'))
        .where((s) => s.isNotEmpty)
        .map((s) => s.capitalize())
        .join(' ');
  }
}
