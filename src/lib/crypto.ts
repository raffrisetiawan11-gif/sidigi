/**
 * Menghasilkan hash SHA-256 hex untuk verifikasi PIN mahasiswa yang aman.
 */
export async function hashStudentPin(studentId: string, pin: string): Promise<string> {
  const input = `${studentId}:${pin.trim()}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}
