// Fixed AI Voice Generator "clear" English narration, aligned to measured sentence pauses. Cue times in seconds.
export default {
  "intro": {
    "file": "intro-v11.mp3",
    "duration": 17.04,
    "cues": [
      {
        "text": "Now you will learn a new way to control the cursor with your hands.",
        "start": 0.0,
        "speechStart": 0.0,
        "end": 3.62
      },
      {
        "text": "Watch each demonstration and answer the questions that follow.",
        "start": 3.62,
        "speechStart": 3.785,
        "end": 7.49
      },
      {
        "text": "You must pass all three knowledge checks to continue. You have up to three attempts for each check.",
        "start": 7.49,
        "speechStart": 7.7913,
        "end": 13.68
      },
      {
        "text": "You can replay each demonstration whenever you need.",
        "start": 13.68,
        "speechStart": 13.8672,
        "end": 17.04
      }
    ]
  },
  "constraints": {
    "file": "constraints-v11.mp3",
    "duration": 8.928,
    "cues": [
      {
        "text": "First, learn which directions each hand can move.",
        "start": 0.0,
        "speechStart": 0.0,
        "end": 3.37
      },
      {
        "text": "Your left hand should only move up and down.",
        "start": 3.37,
        "speechStart": 3.5674,
        "end": 6.02
      },
      {
        "text": "Your right hand should only move left and right.",
        "start": 6.02,
        "speechStart": 6.2171,
        "end": 8.928
      }
    ]
  },
  "axes": {
    "file": "axes-v11.mp3",
    "duration": 13.248,
    "cues": [
      {
        "text": "Next, learn which cursor axis each hand controls.",
        "start": 0.0,
        "speechStart": 0.0,
        "end": 3.39
      },
      {
        "text": "Moving your left hand up and down controls the cursor's left-to-right movement.",
        "start": 3.39,
        "speechStart": 3.7713,
        "end": 8.39
      },
      {
        "text": "Moving your right hand left and right controls the cursor's up-and-down movement.",
        "start": 8.39,
        "speechStart": 9.3533,
        "end": 13.248
      }
    ]
  },
  "directions": {
    "file": "directions-v25-v11.mp3",
    "duration": 16.776,
    "cues": [
      {
        "text": "Finally, learn how each hand movement changes the cursor's direction.",
        "start": 0.0,
        "speechStart": 0.0,
        "end": 3.75
      },
      {
        "text": "Move your left hand up to move the cursor right.",
        "start": 3.75,
        "speechStart": 4.1637,
        "end": 6.82
      },
      {
        "text": "Move your left hand down to move the cursor left.",
        "start": 6.82,
        "speechStart": 7.102,
        "end": 9.85
      },
      {
        "text": "Move your right hand right to move the cursor up.",
        "start": 9.85,
        "speechStart": 10.2674,
        "end": 12.96
      },
      {
        "text": "Move your right hand left to move the cursor down.",
        "start": 12.96,
        "speechStart": 13.3141,
        "end": 16.776
      }
    ]
  },
  "directionsV28": {
    "file": "directions-v28-v11.mp3",
    "duration": 16.776,
    "cues": [
      {
        "text": "Finally, learn how each hand movement changes the cursor's direction.",
        "start": 0.0,
        "speechStart": 0.0,
        "end": 4.416
      },
      {
        "text": "Move your left hand up to move the cursor right.",
        "start": 4.416,
        "speechStart": 4.8108,
        "end": 7.6
      },
      {
        "text": "Move your left hand down to move the cursor left.",
        "start": 7.6,
        "speechStart": 7.8749,
        "end": 10.598
      },
      {
        "text": "Move your right hand right to move the cursor down.",
        "start": 10.598,
        "speechStart": 10.7973,
        "end": 13.403
      },
      {
        "text": "Move your right hand left to move the cursor up.",
        "start": 13.403,
        "speechStart": 13.6162,
        "end": 16.776
      }
    ]
  },
  "prompts": {
    "constraints": {"file":"prompt-constraints-v8.mp3","duration":2.952},
    "axes": {"file":"prompt-axes-v8.mp3","duration":3.864},
    "final": {"file":"prompt-final-v8.mp3","duration":2.208},
    "inverse": {"file":"prompt-inverse-v8.mp3","duration":3.936},
    "forward": {"file":"prompt-forward-v14.mp3","duration":3.048},
    "ready": {"file":"ready-v15.mp3","duration":8.4}
  }
};
