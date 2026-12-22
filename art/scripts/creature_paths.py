# Where the creatures' scripts keep what they pass to each other (rebuilt at will, not in the repository).
import os, tempfile
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BUILD = os.environ.get('CREATURE_BUILD') or os.path.join(tempfile.gettempdir(), 'skyrunner-creatures')
os.makedirs(BUILD, exist_ok=True)
