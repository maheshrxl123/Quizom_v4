export default function handler(
  _req: unknown,
  res: { status: (code: number) => { json: (body: unknown) => void } },
) {
  res.status(200).json({
    ok: true,
    service: 'quizom-web',
    phase: 'P1',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
}
