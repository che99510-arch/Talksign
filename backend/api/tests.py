from django.test import TestCase
from django.utils import timezone
from datetime import timedelta
from .models import OTPChallenge, UserProfile
from django.contrib.auth import get_user_model

User = get_user_model()


class OTPChallengeModelTest(TestCase):
    def test_valid_otp(self):
        otp = OTPChallenge.objects.create(
            phone_number='+447911123456',
            code='123456',
            expires_at=timezone.now() + timedelta(minutes=10),
        )
        self.assertTrue(otp.is_valid())

    def test_expired_otp(self):
        otp = OTPChallenge.objects.create(
            phone_number='+447911123456',
            code='123456',
            expires_at=timezone.now() - timedelta(minutes=1),
        )
        self.assertFalse(otp.is_valid())

    def test_used_otp(self):
        otp = OTPChallenge.objects.create(
            phone_number='+447911123456',
            code='123456',
            expires_at=timezone.now() + timedelta(minutes=10),
            used=True,
        )
        self.assertFalse(otp.is_valid())


class OTPRequestViewTest(TestCase):
    def test_request_otp_valid_number(self):
        res = self.client.post(
            '/v1/auth/otp/request',
            {'phoneNumber': '+447911123456'},
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.json()['sent'])
        self.assertEqual(OTPChallenge.objects.count(), 1)

    def test_request_otp_invalid_number(self):
        res = self.client.post(
            '/v1/auth/otp/request',
            {'phoneNumber': 'notanumber'},
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 400)

    def test_request_otp_invalidates_previous(self):
        self.client.post(
            '/v1/auth/otp/request',
            {'phoneNumber': '+447911123456'},
            content_type='application/json',
        )
        self.client.post(
            '/v1/auth/otp/request',
            {'phoneNumber': '+447911123456'},
            content_type='application/json',
        )
        # Only one active (unused, unexpired) challenge should remain
        active = OTPChallenge.objects.filter(
            phone_number='+447911123456',
            used=False,
            expires_at__gt=timezone.now(),
        )
        self.assertEqual(active.count(), 1)


class OTPVerifyViewTest(TestCase):
    def setUp(self):
        OTPChallenge.objects.create(
            phone_number='+447911123456',
            code='999888',
            expires_at=timezone.now() + timedelta(minutes=10),
        )

    def test_verify_correct_code_new_user(self):
        res = self.client.post(
            '/v1/auth/otp/verify',
            {'phoneNumber': '+447911123456', 'code': '999888'},
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertIn('accessToken', data)
        self.assertTrue(data['isNewUser'])

    def test_verify_wrong_code(self):
        res = self.client.post(
            '/v1/auth/otp/verify',
            {'phoneNumber': '+447911123456', 'code': '000000'},
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 401)

    def test_verify_code_cannot_be_reused(self):
        self.client.post(
            '/v1/auth/otp/verify',
            {'phoneNumber': '+447911123456', 'code': '999888'},
            content_type='application/json',
        )
        res2 = self.client.post(
            '/v1/auth/otp/verify',
            {'phoneNumber': '+447911123456', 'code': '999888'},
            content_type='application/json',
        )
        self.assertEqual(res2.status_code, 401)

    def test_verify_returning_user(self):
        # First verify to create the user
        self.client.post(
            '/v1/auth/otp/verify',
            {'phoneNumber': '+447911123456', 'code': '999888'},
            content_type='application/json',
        )
        # Request a fresh OTP and verify again
        OTPChallenge.objects.create(
            phone_number='+447911123456',
            code='111222',
            expires_at=timezone.now() + timedelta(minutes=10),
        )
        res = self.client.post(
            '/v1/auth/otp/verify',
            {'phoneNumber': '+447911123456', 'code': '111222'},
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 200)
        self.assertFalse(res.json()['isNewUser'])
