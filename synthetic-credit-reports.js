"use strict";

(() => {
  const examples = [
    {
      bureau: "equifax",
      documentId: "demo-equifax-2026",
      source: {
        generatedDate: "2026-03-01",
        tradelines: [
          {
            creditor: "Harbor Community Bank, N.A.",
            accountNo: "XXXX-4432",
            classification: "revolving",
            responsibility: "individual",
            opened: "2021-06-02",
            closed: null,
            status: "current",
            balance: "1800.00",
            limit: "4000.00",
            pastDue: "0.00",
            paymentGrid: [{ month: "2026-02", status: "current" }],
            firstDelinquency: null,
            lastUpdated: "2026-02-20",
            remarks: []
          },
          {
            creditor: "Maple Recovery Services",
            originalCreditor: "Northstar Telecom",
            collectionAgency: "Maple Recovery Services",
            accountNo: "XXXX-8821",
            classification: "collection",
            responsibility: "individual",
            opened: "2025-01-10",
            closed: null,
            status: "collection",
            balance: "420.00",
            limit: null,
            pastDue: "420.00",
            paymentGrid: [],
            firstDelinquency: "2018-02-01",
            lastUpdated: "2026-02-14",
            collectionAssigned: "2025-02-01",
            collectionAmount: "420.00",
            collectionStatus: "active",
            remarks: ["Fictional consumer remark for parser demonstration."]
          },
          {
            creditor: "New Leaf Collections",
            originalCreditor: "Northstar Telecom",
            collectionAgency: "New Leaf Collections",
            accountNo: "XXXX-9901",
            classification: "collection",
            responsibility: "individual",
            opened: "2025-01-10",
            closed: null,
            status: "collection",
            balance: "420.00",
            limit: null,
            pastDue: "420.00",
            paymentGrid: [],
            firstDelinquency: "2020-02-01",
            lastUpdated: "2026-02-14",
            collectionAssigned: "2025-03-01",
            collectionAmount: "420.00",
            collectionStatus: "active",
            remarks: []
          }
        ],
        inquiryRecords: [{ requester: "Fictional Auto Finance", date: "2026-01-12", type: "auto loan" }]
      }
    },
    {
      bureau: "experian",
      documentId: "demo-experian-2026",
      source: {
        reportDate: "2026-02-28",
        accounts: [
          {
            subscriberName: "Harbor Community Bank",
            maskedAccountNumber: "**** 4432",
            accountType: "Credit Card",
            ownership: "individual",
            openDate: "2021-06-02",
            closeDate: null,
            accountStatus: "current",
            currentBalance: "1775.00",
            creditLimit: "4000.00",
            pastDueAmount: "0.00",
            paymentHistory: [{ month: "2026-02", rating: "30 days late" }],
            dateOfFirstDelinquency: null,
            lastReported: "2026-02-05",
            consumerRemarks: []
          },
          {
            subscriberName: "Maple Recovery Services",
            originalCreditorName: "Northstar Telecom",
            collector: "Maple Recovery Services",
            maskedAccountNumber: "XXXX8821",
            accountType: "debt collection",
            ownership: "individual",
            openDate: "2025-01-10",
            closeDate: null,
            accountStatus: "collection",
            currentBalance: "420.00",
            creditLimit: null,
            pastDueAmount: "420.00",
            paymentHistory: [],
            dateOfFirstDelinquency: "2018-02-01",
            lastReported: "2026-02-01",
            collectionDate: "2025-02-01",
            collectionBalance: "420.00",
            collectionStatus: "active",
            consumerRemarks: []
          }
        ],
        inquiries: [{ subscriber: "Fictional Auto Finance", inquiryDate: "2026-01-12", businessType: "auto loan" }]
      }
    },
    {
      bureau: "transunion",
      documentId: "demo-transunion-2026",
      source: {
        asOfDate: "2026-01-01",
        trades: [
          {
            name: "HARBOR COMMUNITY BANK",
            accountMask: "xxxx4432",
            portfolioType: "bankcard",
            responsibilityType: "joint",
            openedOn: "2021-06-02",
            closedOn: null,
            statusText: "late",
            balanceOwed: "1700.00",
            creditLine: "3600.00",
            paymentHistoryMonthly: [{ period: "2026-02", rating: "current" }],
            delinquencyDate: null,
            updatedDate: "2026-01-01",
            consumerStatement: []
          },
          {
            name: "Maple Recovery Services",
            originalName: "Northstar Telecom",
            agency: "Maple Recovery Services",
            accountMask: "XX-8821",
            portfolioType: "collection",
            responsibilityType: "individual",
            openedOn: "2025-01-10",
            closedOn: null,
            statusText: "collection",
            balanceOwed: "420.00",
            creditLine: null,
            pastDue: "420.00",
            paymentHistoryMonthly: [],
            delinquencyDate: "2018-02-01",
            updatedDate: "2026-01-01",
            assignedDate: "2025-02-01",
            placedAmount: "420.00",
            collectionStatus: "active",
            consumerStatement: []
          }
        ],
        creditRequests: [{ company: "Fictional Auto Finance", date: "2026-01-12", purpose: "auto loan" }]
      }
    }
  ];

  function loadReports(parser = globalThis.CreditReportIntelligence) {
    if (!parser) throw new Error("Credit report parser is unavailable.");
    return examples.map(example =>
      parser.parseStructuredReport(example.bureau, example.documentId, JSON.stringify(example.source))
    );
  }

  const api = { loadReports };
  globalThis.SyntheticCreditReports = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
