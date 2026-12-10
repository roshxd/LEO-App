"""
Speech recognition module (Report Section 4.2.3 and 5.2.1).

    1. Browser records WebM audio with MediaRecorder and posts it here.
    2. pydub + FFmpeg convert it to 16 kHz mono WAV, normalised volume.
    3. SpeechRecognition sends it to the Google Web Speech API (en-IN).
    4. If confidence is below 0.5 or nothing is heard, the child is asked
       to try once more instead of the answer being marked wrong.
    5. The temporary audio file is deleted straight away. Only the
       transcript and confidence are kept.
"""
import os
import tempfile

MIN_CONFIDENCE = 0.5
LANGUAGE = "en-IN"
SAMPLE_RATE = 16000


def convert_to_wav(src_path, dst_path):
    from pydub import AudioSegment
    from pydub.effects import normalize

    audio = AudioSegment.from_file(src_path)
    audio = normalize(audio).set_frame_rate(SAMPLE_RATE).set_channels(1).set_sample_width(2)
    audio.export(dst_path, format="wav")


def recognise(wav_path):
    import speech_recognition as sr

    recogniser = sr.Recognizer()
    with sr.AudioFile(wav_path) as source:
        audio = recogniser.record(source)
    try:
        raw = recogniser.recognize_google(audio, language=LANGUAGE, show_all=True)
    except sr.UnknownValueError:
        raw = []
    if not raw or not raw.get("alternative"):
        return "", 0.0
    best = raw["alternative"][0]
    # Google returns a confidence only for the top result. When it is
    # missing the result was still the best guess, so treat it as 0.6.
    return best.get("transcript", ""), float(best.get("confidence", 0.6))


def transcribe_upload(file_storage):
    """file_storage: werkzeug FileStorage from request.files['audio']"""
    tmp_dir = tempfile.mkdtemp(prefix="leo_")
    src = os.path.join(tmp_dir, "input.webm")
    wav = os.path.join(tmp_dir, "input.wav")
    try:
        file_storage.save(src)
        convert_to_wav(src, wav)
        transcript, confidence = recognise(wav)
    finally:
        for path in (src, wav):
            if os.path.exists(path):
                os.remove(path)
        os.rmdir(tmp_dir)
    retry = (not transcript.strip()) or confidence < MIN_CONFIDENCE
    return {"transcript": transcript, "confidence": round(confidence, 3), "retry": retry}
