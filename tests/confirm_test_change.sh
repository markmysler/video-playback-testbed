#!/bin/bash

set -e

echo "==============================================================================="
echo "TEST CHANGE CONFIRMATION REQUIRED"
echo "==============================================================================="
echo ""
echo "This script is designed to prevent unauthorized changes to the test suite."
echo "Any modifications to test files, test structure, or test expectations must"
echo "be explicitly confirmed to maintain test integrity."
echo ""
echo "PROPOSED TEST CHANGES:"
echo "----------------------"

if [ $# -eq 0 ]; then
    echo "No specific changes provided. Please describe the test changes:"
    echo "Example usage: ./confirm_test_change.sh 'Updated validation tests for new URL format'"
    exit 1
fi

echo "Change description: $1"
echo ""
echo "WARNING: Test changes can compromise the reliability of the test suite."
echo "Only proceed if you understand the implications of these changes."
echo ""
echo "CONFIRMATION REQUIRED:"
echo "To proceed with these test changes, type exactly: CONFIRM_TEST_CHANGE"
echo "(without quotes)"
echo ""
echo -n "Confirmation: "
read -r confirmation

if [ "$confirmation" = "CONFIRM_TEST_CHANGE" ]; then
    echo ""
    echo "✓ Test change confirmed. Proceeding with modifications."
    echo "Timestamp: $(date)"
    echo "Change: $1" >> test_change_log.txt
    echo "Confirmed at: $(date)" >> test_change_log.txt
    echo "---" >> test_change_log.txt
    exit 0
else
    echo ""
    echo "✗ Test change NOT confirmed. Exiting without changes."
    echo "Received: '$confirmation'"
    echo "Expected: 'CONFIRM_TEST_CHANGE'"
    exit 1
fi