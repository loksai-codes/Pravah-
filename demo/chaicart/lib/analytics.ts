// Local stand-in for a third-party analytics SDK.
export const analytics: {
  track(event: 'checkout', properties: { email: string; phone: string }): void;
} = {
  track() {
    // Discard the event without making a network request.
  },
};
