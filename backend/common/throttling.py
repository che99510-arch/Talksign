from rest_framework.throttling import ScopedRateThrottle


class WriteScopedThrottleMixin:
    def get_throttles(self):
        throttles = super().get_throttles()
        if self.request.method == 'POST':
            return throttles
        return [t for t in throttles if not isinstance(t, ScopedRateThrottle)]
