#!/usr/bin/env python3
"""
Simple test script to verify the FSM parser web interface
"""

import requests
import json

def test_fsm_parser():
    """Test the FSM parser endpoint"""
    try:
        # Test the parse_fsm endpoint
        response = requests.get('http://localhost:5000/parse_fsm')
        
        if response.status_code == 200:
            data = response.json()
            
            if data.get('success'):
                print("✅ FSM Parser Test PASSED")
                print(f"   - Parsed {len(data.get('tokens', []))} tokens")
                print(f"   - Found {len(data.get('analysis', {}).get('states', {}))} states")
                print(f"   - Found {len(data.get('analysis', {}).get('chord_states', {}))} chord states")
                print(f"   - Generated {len(data.get('analysis', {}).get('visualization_data', {}).get('nodes', []))} visualization nodes")
                print(f"   - Generated {len(data.get('analysis', {}).get('visualization_data', {}).get('edges', []))} visualization edges")
                
                # Show some example chord states
                chord_states = data.get('analysis', {}).get('chord_states', {})
                if chord_states:
                    print("   - Example chord states:")
                    for i, (state, chord) in enumerate(list(chord_states.items())[:5]):
                        print(f"     State {state}: {chord}")
                
                return True
            else:
                print("❌ FSM Parser Test FAILED")
                print(f"   Error: {data.get('error', 'Unknown error')}")
                return False
        else:
            print(f"❌ FSM Parser Test FAILED - HTTP {response.status_code}")
            return False
            
    except requests.exceptions.ConnectionError:
        print("❌ FSM Parser Test FAILED - Cannot connect to server")
        print("   Make sure the Flask app is running on http://localhost:5000")
        return False
    except Exception as e:
        print(f"❌ FSM Parser Test FAILED - {str(e)}")
        return False

if __name__ == "__main__":
    print("Testing FSM Parser Web Interface...")
    print("=" * 50)
    
    success = test_fsm_parser()
    
    print("=" * 50)
    if success:
        print("🎉 All tests passed! The FSM parser is working correctly.")
        print("\nYou can now:")
        print("1. Open http://localhost:5000 in your browser")
        print("2. Click on the 'FSM Parser' tab")
        print("3. Click 'Parse FSM File' to see the results")
    else:
        print("💥 Tests failed. Please check the error messages above.")