const MOCK_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAtUlEQVR4nO3ZsQ3DMAwEwXb/pfNARyGlQyGoIJFzj6XxJ4Fsq3vfr/frBfg1gALQABqABtAANIAG0AA0gAagATQADaABaAANQANoABpAA9AAGoAG0AA0gAagATQADaABaAANQANoABpAA9AAGoAG0AA0gAagATQADaABaAANQANoABpAA9AAGoAG0AA0gAagATQADaABaAANQANoABpAA9AAGoAG0AA0gAagATQADaABaAANQANoABpAA9AAGoAG0AA0gAagATT4BTXUAqK8pWoCAAAAAElFTkSuQmCC";

export async function generateWithMock(_task, _prompt, config = {}) {
  const responses = config.mock?.responses || [];
  const index = config.mock ? config.mock.responseIndex || 0 : 0;
  const selected = responses[index] || {};
  if (config.mock) {
    config.mock.responseIndex = index + 1;
  }

  return {
    provider: "mock",
    imageBuffer: Buffer.from(MOCK_PNG_BASE64, "base64"),
    description: selected.description || "mock generated image",
  };
}
