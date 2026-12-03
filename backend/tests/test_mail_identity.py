import unittest
from app.mail_identity import colleague_label, staff_label, contact_evidence

class MailIdentityTests(unittest.TestCase):
    def test_contact_does_not_transfer_ownership(self):
        customer={'customer_tags':['original'], 'business_owner':'peter'}
        contact_evidence(customer, {'sender':'zhiwu@neonlion.cn','receiver':'customer@example.org'})
        contact_evidence(customer, {'sender':'info@neonlion.cn','receiver':'customer@example.org'})
        self.assertEqual(customer['business_owner'], 'peter')
        self.assertEqual(customer['latest_contact_person'], 'zhiwu')
        self.assertEqual(customer['customer_tags'], ['original'])
        self.assertEqual(len(customer['contact_mailboxes']), 2)

    def test_zhiwu_aliases(self):
        for address in ('zhiwu@neonlion.cn','Zhiwu <zhiwu@neonliontech.com>'):
            self.assertEqual(staff_label(address),'Zhiwu')
    def test_aliases_share_person(self):
        for address in ('info@neonlion.cn', 'peter@neonliontech.com', 'Peter <INFO@NEONLION.CN>'):
            self.assertEqual(colleague_label(address), '同事：peter')

    def test_unknown_is_not_attributed(self):
        for address in (None, '', 'zhiwu@neonlion.cn', 'info@neonlion.cn.evil.test', 'ataur.rahman@scclbd.com'):
            self.assertIsNone(colleague_label(address))
