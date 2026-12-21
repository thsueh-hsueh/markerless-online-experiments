// Fixed AI Voice Generator "clear" English narration, aligned to measured sentence pauses. Cue times in seconds.
export default {
  "intro": {
    "file": "intro-v7.mp3",
    "duration": 12.6,
    "cues": [
      {
        "text": "Now you will learn a new way to control the cursor with your hands.",
        "start": 0.0,
        "speechStart": 0.0,
        "end": 4.5
      },
      {
        "text": "Watch each demonstration and answer the questions that follow.",
        "start": 4.5,
        "speechStart": 4.9977,
        "end": 8.8
      },
      {
        "text": "You can replay each demonstration whenever you need.",
        "start": 8.8,
        "speechStart": 9.3861,
        "end": 12.6
      }
    ]
  },
  "constraints": {
    "file": "constraints-v8.mp3",
    "duration": 9.576,
    "cues": [
      {
        "text": "Layer 1: Learn which directions each hand can move.",
        "start": 0.0,
        "speechStart": 0.0,
        "end": 4.5
      },
      {
        "text": "Your left hand should only move up and down.",
        "start": 4.5,
        "speechStart": 4.742,
        "end": 6.8
      },
      {
        "text": "Your right hand should only move left and right.",
        "start": 6.8,
        "speechStart": 6.982,
        "end": 9.576
      }
    ]
  },
  "axes": {
    "file": "axes-v8.mp3",
    "duration": 13.464,
    "cues": [
      {
        "text": "Layer 2: Learn which cursor axis each hand controls.",
        "start": 0.0,
        "speechStart": 0.0,
        "end": 4.0
      },
      {
        "text": "Moving your left hand up and down controls the cursor's left-to-right movement.",
        "start": 4.0,
        "speechStart": 4.186,
        "end": 8.3
      },
      {
        "text": "Moving your right hand left and right controls the cursor's up-and-down movement.",
        "start": 8.3,
        "speechStart": 8.603,
        "end": 13.464
      }
    ]
  },
  "directions": {
    "file": "directions-v8.mp3",
    "duration": 17.04,
    "cues": [
      {
        "text": "Layer 3: Learn how each hand movement changes the cursor's direction.",
        "start": 0.0,
        "speechStart": 0.0,
        "end": 4.47
      },
      {
        "text": "Move your left hand up to move the cursor right.",
        "start": 4.47,
        "speechStart": 4.777,
        "end": 7.25
      },
      {
        "text": "Move your left hand down to move the cursor left.",
        "start": 7.25,
        "speechStart": 7.481,
        "end": 10.06
      },
      {
        "text": "Move your right hand right to move the cursor up.",
        "start": 10.06,
        "speechStart": 10.254,
        "end": 12.91
      },
      {
        "text": "Move your right hand left to move the cursor down.",
        "start": 12.91,
        "speechStart": 13.256,
        "end": 17.04
      }
    ]
  },
  "directionsV28": {
    "file": "directions-v28-v10.mp3",
    "duration": 16.608,
    "cues": [
      {
        "text": "Layer 3: Learn how each hand movement changes the cursor's direction.",
        "start": 0.0,
        "speechStart": 0.0,
        "end": 4.55
      },
      {
        "text": "Move your left hand up to move the cursor right.",
        "start": 4.55,
        "speechStart": 4.7596,
        "end": 7.12
      },
      {
        "text": "Move your left hand down to move the cursor left.",
        "start": 7.12,
        "speechStart": 7.2788,
        "end": 9.98
      },
      {
        "text": "Move your right hand right to move the cursor down.",
        "start": 9.98,
        "speechStart": 10.2495,
        "end": 13.17
      },
      {
        "text": "Move your right hand left to move the cursor up.",
        "start": 13.17,
        "speechStart": 13.5031,
        "end": 16.608
      }
    ]
  },
  "prompts": {
    "constraints": {"file":"prompt-constraints-v8.mp3","duration":2.952},
    "axes": {"file":"prompt-axes-v8.mp3","duration":3.864},
    "final": {"file":"prompt-final-v8.mp3","duration":2.208},
    "inverse": {"file":"prompt-inverse-v8.mp3","duration":3.936},
    "forward": {"file":"prompt-forward-v8.mp3","duration":1.992}
  }
};
