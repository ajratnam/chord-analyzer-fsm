"""
FSM Parser for Chord Detection Grammar
Implements LL(1) parser with parsing tables and visualization
"""

import re
from typing import List, Dict, Set, Tuple, Optional, Any
from dataclasses import dataclass
from enum import Enum
import json

class TokenType(Enum):
    # Terminals
    DIGIT = "DIGIT"
    KEY = "KEY"
    ACCENT = "ACCENT"
    CHORD_TYPE = "CHORD_TYPE"
    SPACE = "SPACE"
    DOT = "DOT"
    NEWLINE = "NEWLINE"
    START = "START"
    EPSILON = "EPSILON"
    EOF = "EOF"
    
    # Non-terminals
    GRAMMAR = "GRAMMAR"
    STATEMENTS = "STATEMENTS"
    STATEMENT = "STATEMENT"
    STATE = "STATE"
    TRANSITIONS = "TRANSITIONS"
    TRANSITION = "TRANSITION"
    NOTE = "NOTE"
    NAME = "NAME"

@dataclass
class Token:
    type: TokenType
    value: str
    line: int
    column: int

@dataclass
class ParseNode:
    type: TokenType
    value: str
    children: List['ParseNode']
    token: Optional[Token] = None

class FSMLexer:
    """Lexical analyzer for FSM grammar"""
    
    def __init__(self, text: str):
        self.text = text
        self.pos = 0
        self.line = 1
        self.column = 1
        self.tokens = []
        
    def tokenize(self) -> List[Token]:
        """Tokenize the input text"""
        while self.pos < len(self.text):
            if self._match_whitespace():
                continue
            elif self._match_newline():
                continue
            elif self._match_start():
                continue
            elif self._match_chord_type():
                continue
            elif self._match_key():
                continue
            elif self._match_accent():
                continue
            elif self._match_digit():
                continue
            elif self._match_dot():
                continue
            else:
                self._advance()
                
        self.tokens.append(Token(TokenType.EOF, "", self.line, self.column))
        return self.tokens
    
    def _current_char(self) -> str:
        if self.pos >= len(self.text):
            return ""
        return self.text[self.pos]
    
    def _peek_char(self, offset: int = 1) -> str:
        peek_pos = self.pos + offset
        if peek_pos >= len(self.text):
            return ""
        return self.text[peek_pos]
    
    def _advance(self):
        if self.pos < len(self.text) and self.text[self.pos] == '\n':
            self.line += 1
            self.column = 1
        else:
            self.column += 1
        self.pos += 1
    
    def _match_whitespace(self) -> bool:
        if self._current_char() == ' ':
            self.tokens.append(Token(TokenType.SPACE, " ", self.line, self.column))
            self._advance()
            return True
        return False
    
    def _match_newline(self) -> bool:
        if self._current_char() == '\n':
            self.tokens.append(Token(TokenType.NEWLINE, "\n", self.line, self.column))
            self._advance()
            return True
        return False
    
    def _match_start(self) -> bool:
        if self.text[self.pos:self.pos+5] == "START":
            self.tokens.append(Token(TokenType.START, "START", self.line, self.column))
            for _ in range(5):
                self._advance()
            return True
        return False
    
    def _match_chord_type(self) -> bool:
        chord_types = ["Mj7", "Mj6", "Mj", "Dom7", "Mn7", "Mn6", "Mn", "Dim7", "Dim", "Aug"]
        for chord_type in chord_types:
            if self.text[self.pos:self.pos+len(chord_type)] == chord_type:
                self.tokens.append(Token(TokenType.CHORD_TYPE, chord_type, self.line, self.column))
                for _ in range(len(chord_type)):
                    self._advance()
                return True
        return False
    
    def _match_key(self) -> bool:
        if self._current_char() in "ABCDEFG":
            self.tokens.append(Token(TokenType.KEY, self._current_char(), self.line, self.column))
            self._advance()
            return True
        return False
    
    def _match_accent(self) -> bool:
        if self._current_char() in "#♭":
            self.tokens.append(Token(TokenType.ACCENT, self._current_char(), self.line, self.column))
            self._advance()
            return True
        return False
    
    def _match_digit(self) -> bool:
        if self._current_char().isdigit():
            self.tokens.append(Token(TokenType.DIGIT, self._current_char(), self.line, self.column))
            self._advance()
            return True
        return False
    
    def _match_dot(self) -> bool:
        if self._current_char() == '.':
            self.tokens.append(Token(TokenType.DOT, ".", self.line, self.column))
            self._advance()
            return True
        return False

class SimpleFSMParser:
    """Simple recursive descent parser for FSM format"""
    
    def __init__(self):
        self.tokens = []
        self.pos = 0
        self.current_token = None
        self.parse_tree = None
        self.errors = []
    
    def parse(self, tokens: List[Token]) -> ParseNode:
        """Parse tokens using simple recursive descent"""
        self.tokens = tokens
        self.pos = 0
        self.current_token = self.tokens[0] if tokens else None
        self.errors = []
        
        try:
            self.parse_tree = self._parse_fsm()
            return self.parse_tree
        except Exception as e:
            self.errors.append(f"Parse error: {str(e)}")
            return None
    
    def _advance(self):
        """Move to next token"""
        if self.pos < len(self.tokens) - 1:
            self.pos += 1
            self.current_token = self.tokens[self.pos]
    
    def _match(self, expected_type: TokenType) -> Token:
        """Check if current token matches expected type"""
        if self.current_token and self.current_token.type == expected_type:
            token = self.current_token
            self._advance()
            return token
        return None
    
    def _parse_fsm(self) -> ParseNode:
        """Parse the entire FSM file"""
        node = ParseNode(TokenType.GRAMMAR, "FSM", [])
        
        while self.current_token and self.current_token.type != TokenType.EOF:
            # Skip newlines
            if self.current_token.type == TokenType.NEWLINE:
                self._advance()
                continue
            
            # Parse FSM line
            line = self._parse_fsm_line()
            if line:
                node.children.append(line)
        
        return node
    
    def _parse_fsm_line(self) -> ParseNode:
        """Parse a single FSM line: STATE SPACE [TRANSITIONS SPACE] NAME"""
        if not self.current_token or self.current_token.type != TokenType.DIGIT:
            return None
        
        node = ParseNode(TokenType.STATEMENT, "FSM_LINE", [])
        
        # Parse state number
        state_value = ""
        while self.current_token and self.current_token.type == TokenType.DIGIT:
            digit_token = self._match(TokenType.DIGIT)
            state_value += digit_token.value
        
        state_node = ParseNode(TokenType.STATE, state_value, [])
        node.children.append(state_node)
        
        # Expect space
        if self.current_token and self.current_token.type == TokenType.SPACE:
            self._advance()
        
        # Parse transitions and name
        transitions = []
        name = ""
        
        while self.current_token and self.current_token.type not in [TokenType.NEWLINE, TokenType.EOF]:
            if self.current_token.type == TokenType.KEY:
                # This could be a transition or part of the name
                transition = self._try_parse_transition()
                if transition:
                    transitions.append(transition)
                else:
                    # Must be the name
                    name = self._parse_remaining_as_name()
                    break
            elif self.current_token.type == TokenType.START:
                name = "START"
                self._advance()
                break
            elif self.current_token.type == TokenType.SPACE:
                self._advance()
            else:
                self._advance()
        
        # Add transitions if any
        if transitions:
            transitions_node = ParseNode(TokenType.TRANSITIONS, "TRANSITIONS", transitions)
            node.children.append(transitions_node)
        
        # Add name
        name_node = ParseNode(TokenType.NAME, name or "ε", [])
        node.children.append(name_node)
        
        return node
    
    def _try_parse_transition(self) -> ParseNode:
        """Try to parse a transition, return None if it's actually the name"""
        if not self.current_token or self.current_token.type != TokenType.KEY:
            return None
        
        # Save position in case we need to backtrack
        saved_pos = self.pos
        saved_token = self.current_token
        
        # Parse note
        note = ""
        key_token = self._match(TokenType.KEY)
        note += key_token.value
        
        # Check for accent
        if self.current_token and self.current_token.type == TokenType.ACCENT:
            accent_token = self._match(TokenType.ACCENT)
            note += accent_token.value
        
        # Check for dot
        has_dot = False
        if self.current_token and self.current_token.type == TokenType.DOT:
            has_dot = True
            self._advance()
        
        # Expect space
        if self.current_token and self.current_token.type == TokenType.SPACE:
            self._advance()
        else:
            # Not a transition, backtrack
            self.pos = saved_pos
            self.current_token = saved_token
            return None
        
        # Expect state number
        if self.current_token and self.current_token.type == TokenType.DIGIT:
            target_state = ""
            while self.current_token and self.current_token.type == TokenType.DIGIT:
                digit_token = self._match(TokenType.DIGIT)
                target_state += digit_token.value
            
            # This is a valid transition
            transition_node = ParseNode(TokenType.TRANSITION, f"{note}{'.' if has_dot else ''} {target_state}", [])
            return transition_node
        else:
            # Not a transition, backtrack
            self.pos = saved_pos
            self.current_token = saved_token
            return None
    
    def _parse_remaining_as_name(self) -> str:
        """Parse the remaining tokens as a chord name"""
        name = ""
        
        # Parse note
        if self.current_token and self.current_token.type == TokenType.KEY:
            key_token = self._match(TokenType.KEY)
            name += key_token.value
            
            # Check for accent
            if self.current_token and self.current_token.type == TokenType.ACCENT:
                accent_token = self._match(TokenType.ACCENT)
                name += accent_token.value
            
            # Check for chord type
            if self.current_token and self.current_token.type == TokenType.CHORD_TYPE:
                chord_token = self._match(TokenType.CHORD_TYPE)
                name += chord_token.value
        
        return name
    def get_grammar_json(self) -> str:
        """Get grammar rules using the exact grammar specification provided"""
        # Use the exact grammar rules as specified
        grammar_table = {
            "GRAMMAR": "STATEMENTS $",
            "STATEMENTS": "STATEMENT | STATEMENT NEWLINE STATEMENTS",
            "STATEMENT": "STATE SPACE TRANSITIONS SPACE NAME | STATE SPACE NAME | ε",
            "STATE": "DIGIT | DIGIT STATE",
            "TRANSITIONS": "TRANSITION | TRANSITION SPACE TRANSITIONS",
            "TRANSITION": "NOTE SPACE STATE | NOTE DOT SPACE STATE",
            "NOTE": "KEY | KEY ACCENT",
            "NAME": "NOTE CHORD_TYPE | \"START\" | ε",
            "KEY": "\"A\" | \"B\" | \"C\" | \"D\" | \"E\" | \"F\" | \"G\"",
            "ACCENT": "\"#\" | \"♭\"",
            "CHORD_TYPE": "\"Mj\" | \"Mj6\" | \"Mj7\" | \"Dom7\" | \"Mn\" | \"Mn6\" | \"Mn7\" | \"Dim\" | \"Dim7\" | \"Aug\"",
            "SPACE": "\" \"",
            "DOT": "\".\"",
            "DIGIT": "\"0\" | \"1\" | \"2\" | \"3\" | \"4\" | \"5\" | \"6\" | \"7\" | \"8\" | \"9\"",
            "NEWLINE": "\"\\n\""
        }
        
        return json.dumps(grammar_table, indent=2)
    
    def get_parsing_table_json(self) -> str:
        """Generate actual LL(1) parsing table"""
        # LL(1) parsing table for the FSM grammar
        # Format: "NonTerminal,Terminal": "Production"
        parsing_table = {
            # GRAMMAR productions
            "GRAMMAR,DIGIT": "STATEMENTS $",
            "GRAMMAR,NEWLINE": "STATEMENTS $",
            
            # STATEMENTS productions
            "STATEMENTS,DIGIT": "STATEMENT NEWLINE STATEMENTS",
            "STATEMENTS,NEWLINE": "STATEMENT NEWLINE STATEMENTS",
            "STATEMENTS,$": "ε",
            
            # STATEMENT productions
            "STATEMENT,DIGIT": "STATE SPACE TRANSITIONS SPACE NAME",
            "STATEMENT,NEWLINE": "ε",
            
            # STATE productions
            "STATE,DIGIT": "DIGIT STATE",
            
            # TRANSITIONS productions
            "TRANSITIONS,KEY": "TRANSITION SPACE TRANSITIONS",
            "TRANSITIONS,SPACE": "ε",
            
            # TRANSITION productions
            "TRANSITION,KEY": "NOTE SPACE STATE",
            
            # NOTE productions
            "NOTE,KEY": "KEY ACCENT",
            
            # NAME productions
            "NAME,KEY": "NOTE CHORD_TYPE",
            "NAME,START": "START",
            "NAME,NEWLINE": "ε",
            "NAME,$": "ε",
            
            # Terminal productions
            "KEY,A": "A",
            "KEY,B": "B", 
            "KEY,C": "C",
            "KEY,D": "D",
            "KEY,E": "E",
            "KEY,F": "F",
            "KEY,G": "G",
            
            "ACCENT,#": "#",
            "ACCENT,♭": "♭",
            
            "CHORD_TYPE,Mj": "Mj",
            "CHORD_TYPE,Mj6": "Mj6",
            "CHORD_TYPE,Mj7": "Mj7",
            "CHORD_TYPE,Dom7": "Dom7",
            "CHORD_TYPE,Mn": "Mn",
            "CHORD_TYPE,Mn6": "Mn6",
            "CHORD_TYPE,Mn7": "Mn7",
            "CHORD_TYPE,Dim": "Dim",
            "CHORD_TYPE,Dim7": "Dim7",
            "CHORD_TYPE,Aug": "Aug",
            
            "SPACE, ": " ",
            "DOT,.": ".",
            "NEWLINE,\\n": "\\n",
            
            "DIGIT,0": "0",
            "DIGIT,1": "1",
            "DIGIT,2": "2",
            "DIGIT,3": "3",
            "DIGIT,4": "4",
            "DIGIT,5": "5",
            "DIGIT,6": "6",
            "DIGIT,7": "7",
            "DIGIT,8": "8",
            "DIGIT,9": "9"
        }
        
        return json.dumps(parsing_table, indent=2)
    
    def get_first_follow_json(self) -> str:
        """Get FIRST and FOLLOW sets for the exact grammar specification"""
        # FIRST and FOLLOW sets computed for the provided grammar
        first_follow = {
            "FIRST": {
                "GRAMMAR": ["DIGIT", "NEWLINE", "ε"],
                "STATEMENTS": ["DIGIT", "NEWLINE", "ε"],
                "STATEMENT": ["DIGIT", "ε"],
                "STATE": ["DIGIT"],
                "TRANSITIONS": ["KEY"],
                "TRANSITION": ["KEY"],
                "NOTE": ["KEY"],
                "NAME": ["KEY", "START", "ε"],
                "KEY": ["A", "B", "C", "D", "E", "F", "G"],
                "ACCENT": ["#", "♭"],
                "CHORD_TYPE": ["Mj", "Mj6", "Mj7", "Dom7", "Mn", "Mn6", "Mn7", "Dim", "Dim7", "Aug"],
                "SPACE": [" "],
                "DOT": ["."],
                "DIGIT": ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"],
                "NEWLINE": ["\\n"]
            },
            "FOLLOW": {
                "GRAMMAR": ["$"],
                "STATEMENTS": ["$"],
                "STATEMENT": ["NEWLINE", "$"],
                "STATE": ["SPACE"],
                "TRANSITIONS": ["SPACE"],
                "TRANSITION": ["SPACE", "KEY"],
                "NOTE": ["CHORD_TYPE", "SPACE", "DOT"],
                "NAME": ["NEWLINE", "$"],
                "KEY": ["ACCENT", "CHORD_TYPE", "SPACE", "DOT"],
                "ACCENT": ["CHORD_TYPE", "SPACE", "DOT"],
                "CHORD_TYPE": ["NEWLINE", "$"],
                "SPACE": ["KEY", "DIGIT", "NOTE", "NAME"],
                "DOT": ["SPACE"],
                "DIGIT": ["DIGIT", "SPACE"],
                "NEWLINE": ["DIGIT", "NEWLINE", "$"]
            }
        }
        
        return json.dumps(first_follow, indent=2)

class FSMAnalyzer:
    """Analyze parsed FSM for chord transitions"""
    
    def __init__(self):
        self.states = {}
        self.transitions = {}
        self.chord_states = {}
    
    def analyze(self, parse_tree: ParseNode) -> Dict[str, Any]:
        """Analyze the parse tree to extract FSM structure"""
        if not parse_tree:
            return {}
        
        self._extract_fsm_data(parse_tree)
        
        return {
            "states": self.states,
            "transitions": self.transitions,
            "chord_states": self.chord_states,
            "visualization_data": self._generate_visualization_data()
        }
    
    def _extract_fsm_data(self, node: ParseNode):
        """Extract FSM data from parse tree"""
        if node.value == "FSM_LINE":
            self._process_fsm_line(node)
        
        for child in node.children:
            self._extract_fsm_data(child)
    
    def _process_fsm_line(self, node: ParseNode):
        """Process a single FSM line"""
        state_value = ""
        transitions = []
        name = ""
        
        for child in node.children:
            if child.type == TokenType.STATE:
                state_value = child.value
            elif child.type == TokenType.TRANSITIONS:
                transitions = self._extract_transitions_from_node(child)
            elif child.type == TokenType.NAME:
                name = child.value if child.value != "ε" else ""
        
        if state_value:
            self.states[state_value] = {
                "transitions": transitions,
                "name": name
            }
            
            if name and name not in ["START", "ε", ""]:
                self.chord_states[state_value] = name
    
    def _extract_transitions_from_node(self, node: ParseNode) -> List[Dict[str, str]]:
        """Extract transitions from TRANSITIONS node"""
        transitions = []
        
        for child in node.children:
            if child.type == TokenType.TRANSITION:
                # Parse the transition value like "C#. 122" or "A 127"
                transition_str = child.value
                parts = transition_str.split()
                
                if len(parts) >= 2:
                    note_part = parts[0]
                    target_state = parts[1]
                    has_dot = note_part.endswith('.')
                    note = note_part.rstrip('.')
                    
                    transitions.append({
                        "note": note,
                        "target_state": target_state,
                        "has_dot": has_dot
                    })
        
        return transitions
    
    def _generate_visualization_data(self) -> Dict[str, Any]:
        """Generate data for FSM visualization"""
        nodes = []
        edges = []
        
        # Create nodes
        for state_id, state_data in self.states.items():
            node = {
                "id": state_id,
                "label": f"State {state_id}",
                "name": state_data["name"],
                "is_chord": state_data["name"] and state_data["name"] != "START",
                "is_start": state_data["name"] == "START"
            }
            nodes.append(node)
        
        # Create edges
        for state_id, state_data in self.states.items():
            for transition in state_data["transitions"]:
                edge = {
                    "from": state_id,
                    "to": transition["target_state"],
                    "label": transition["note"] + ("." if transition["has_dot"] else ""),
                    "note": transition["note"],
                    "has_dot": transition["has_dot"]
                }
                edges.append(edge)
        
        return {
            "nodes": nodes,
            "edges": edges
        }

def parse_fsm_file(file_path: str) -> Dict[str, Any]:
    """Parse FSM file and return analysis results"""
    try:
        with open(file_path, 'r') as f:
            content = f.read()
        
        # Tokenize
        lexer = FSMLexer(content)
        tokens = lexer.tokenize()
        
        # Parse
        parser = SimpleFSMParser()
        parse_tree = parser.parse(tokens)
        
        # Analyze
        analyzer = FSMAnalyzer()
        analysis = analyzer.analyze(parse_tree)
        
        return {
            "success": True,
            "tokens": [{"type": t.type.value, "value": t.value, "line": t.line, "column": t.column} for t in tokens],
            "parse_tree": _serialize_parse_tree(parse_tree) if parse_tree else None,
            "grammar": parser.get_grammar_json(),
            "parsing_table": parser.get_parsing_table_json(),
            "first_follow": parser.get_first_follow_json(),
            "analysis": analysis,
            "errors": parser.errors
        }
    
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }

def _serialize_parse_tree(node: ParseNode) -> Dict[str, Any]:
    """Serialize parse tree for JSON output"""
    return {
        "type": node.type.value,
        "value": node.value,
        "children": [_serialize_parse_tree(child) for child in node.children]
    }

if __name__ == "__main__":
    # Test with the FSM file
    result = parse_fsm_file("chords-stripped.fsm")
    print(json.dumps(result, indent=2))